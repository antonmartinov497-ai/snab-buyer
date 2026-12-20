// НПВХ — более точное обозначение. Из надписи «ПВХ» нельзя понять, подходит ли материал.
const rules = [
  { title: 'Диаметр', re: /(?:DN|Ду)\s*(\d+(?:\/\d+)?)/i },
  { title: 'Длина', re: /(\d+(?:[.,]\d+)?)\s*(мм|м)(?![а-яa-z])/i },
  { title: 'Угол', re: /(\d+(?:[.,]\d+)?)\s*°/ },
  { title: 'Класс жёсткости', re: /SN\s*(\d+)/i },
]

function readMark(text: string, re: RegExp) {
  const match = text.match(re)
  if (!match) return null
  const factor = match[2]?.toLowerCase() === 'м' ? 1000 : 1
  const value = match[1].includes('/') ? match[1] : Number(match[1].replace(',', '.')) * factor
  return { text: match[0], value }
}

export function compareMarks(request: string, offer: string) {
  const marks = rules.flatMap(({ title, re }) => {
    const a = readMark(request, re)
    if (!a) return []
    const b = readMark(offer, re)
    return [
      {
        title,
        requested: a.text,
        offered: b?.text ?? 'Не указано',
        result: !b ? 'missing' : a.value === b.value ? 'equal' : 'different',
      },
    ]
  })
  const material = /Н?ПВХ/i
  const requested = request.match(material)?.[0]
  const offered = offer.match(material)?.[0]
  if (requested)
    marks.push({
      title: 'Материал',
      requested,
      offered: offered ?? 'Не указано',
      result: requested.toUpperCase() === offered?.toUpperCase() ? 'equal' : 'clarify',
    })
  return marks
}
