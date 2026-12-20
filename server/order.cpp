#include "order.h"
#include <algorithm>
#include <climits>
#include <limits>
#include <set>
#include <stdexcept>
#include <utility>

using nlohmann::json;

namespace {
void require(bool valid, const char *message) {
    if (!valid)
        throw std::runtime_error(message);
}

std::int64_t integer(const json &value) {
    require(value.is_number_integer() && value >= 0 && value <= std::numeric_limits<std::int64_t>::max(),
            "Invalid nonnegative integer");
    return value.get<std::int64_t>();
}

// Учитываем, что в интерфейсе копейки должны точно помещаться в JS Number.
constexpr std::int64_t max_safe = 9'007'199'254'740'991;
std::int64_t subtotal(const json &offer, std::int64_t units, std::int64_t running) {
    require(offer.at("supplierName").is_string() && !offer.at("supplierName").empty() &&
                offer.at("supplierSku").is_string() && !offer.at("supplierSku").empty(),
            "Missing supplier or SKU");
    const auto price = integer(offer.at("unitPriceKopecks"));
    require(price <= (max_safe - running) / units, "Order total is out of range");
    return price * units;
}

void check_file(const json &doc) {
    auto file = doc.at("filename").get<std::string>();
    require(file.starts_with("invoice-") && file.ends_with(".pdf") &&
                file.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789-.") == std::string::npos,
            "Bad invoice filename");
}
} // namespace

Order::Order(json data) : base(std::move(data)) {
    require(!number().empty() && number().find_first_not_of("0123456789") == std::string::npos,
            "Invalid request number");
    require(base.at("currency") == "RUB", "Unexpected currency");
    base.erase("processingNote");
    if (base.contains("documents")) {
        documents = std::move(base["documents"]);
        base.erase("documents");
    }
    if (!base.contains("invoice"))
        base["invoice"] = nullptr;
    if (!base.contains("choice"))
        base["choice"] = nullptr;
    if (!base.at("invoice").is_null()) {
        check_file(base.at("invoice"));
        require(base.at("paymentStatus") == "unpaid" || base.at("paymentStatus") == "paid",
                "Bad payment status");
    }
    if (base.contains("paidOn"))
        require(base.contains("approvedOn"), "Payment without approved order");

    const auto &items = base.at("items");
    require(items.is_array() && !items.empty(), "Order is empty");
    std::set<std::int64_t> ids;
    for (const auto &item : items) {
        const auto id = integer(item.at("id"));
        require(id > 0 && ids.insert(id).second, "Duplicate or invalid row");
        const auto qty = integer(item.at("quantity"));
        require(qty > 0 && qty <= max_safe, "Invalid quantity");
        if (item.contains("status")) {
            const bool quoted = !item.at("supplierName").is_null();
            require(item.at("status") == (quoted ? "matched" : "pending"), "Bad line status");
        }
        if (!item.contains("supplierName") || item.at("supplierName").is_null()) {
            require((!item.contains("unitPriceKopecks") || item.at("unitPriceKopecks").is_null()) &&
                        (!item.contains("lineTotalKopecks") || item.at("lineTotalKopecks").is_null()),
                    "Price on unresolved item");
        }
    }

    const auto &choice = base.at("choice");
    if (!choice.is_null()) {
        require(ids.contains(integer(choice.at("itemId"))) && choice.at("options").size() >= 2,
                "Invalid offer alternatives");
        std::set<std::string> skus;
        for (const auto &offer : choice.at("options")) {
            const auto sku = offer.at("supplierSku").get<std::string>();
            require(!sku.empty() && skus.insert(sku).second, "Duplicate SKU");
            // Каждому варианту должен соответствовать проверенный счёт.
            view(Selection{0, sku, true});
        }
    }
    for (const auto &doc : documents)
        check_file(doc);
    const auto first = view();
    for (auto key : {"processedCount", "totalCount", "totalKopecks"})
        if (base.contains(key))
            require(base.at(key) == first.at(key), "Order totals do not match");
}

const std::string &Order::number() const {
    return base.at("number").get_ref<const std::string &>();
}

const json *Order::option(std::string_view sku) const {
    const auto &choice = base.at("choice");
    if (!choice.is_null())
        for (const auto &offer : choice.at("options"))
            if (offer.at("supplierSku").get_ref<const std::string &>() == sku)
                return &offer;
    return nullptr;
}

json Order::view(const Selection &selection) const {
    auto data = base;
    auto &items = data.at("items");
    auto &choice = data.at("choice");
    const auto *selected = option(selection.sku);
    require(selection.sku.empty() || selected, "Unknown saved offer");
    if (!choice.is_null())
        choice["selectedSku"] = selected ? json(selection.sku) : json(nullptr);
    std::int64_t sum = 0;
    std::size_t matched = 0;
    bool needs_choice = false;
    for (auto &item : items) {
        const bool multiple = !choice.is_null() && item.at("id") == choice.at("itemId");
        if (multiple && selected)
            item.update(*selected);
        if (!item.contains("supplierName") || item.at("supplierName").is_null()) {
            item["status"] = multiple ? "choice" : "pending";
            needs_choice |= multiple;
            for (auto field : {"supplierName", "supplierSku", "unitPriceKopecks", "lineTotalKopecks", "shippingEta"})
                item[field] = nullptr;
            continue;
        }
        const auto amount = subtotal(item, integer(item.at("quantity")), sum);
        require(!item.contains("lineTotalKopecks") || item.at("lineTotalKopecks") == amount,
                "Incorrect line total");
        item["status"] = "matched";
        item["lineTotalKopecks"] = amount;
        sum += amount;
        ++matched;
    }

    const auto stage = processing_stage(items.size(), matched + (needs_choice ? 1 : 0), needs_choice,
                                        selection.approved || base.contains("approvedOn"));
    data["stage"] = name(stage);
    data["revision"] = selection.revision;
    data["totalCount"] = items.size();
    data["processedCount"] = matched;
    data["totalKopecks"] = matched ? json(sum) : json(nullptr);

    // У исходной заявки уже есть частичный счёт, у остальных он появляется при согласовании.
    auto &invoice = data.at("invoice");
    if (stage == Stage::approved && invoice.is_null()) {
        for (const auto &doc : documents) {
            if (doc.value("sku", "") != selection.sku)
                continue;
            require(invoice.is_null() && integer(doc.at("totalKopecks")) == sum, "Invoice does not match");
            invoice = {{"number", doc.at("number")}, {"filename", doc.at("filename")}, {"isTraining", true}};
        }
        require(!invoice.is_null(), "Missing invoice");
    }
    if (!invoice.is_null()) {
        require(matched > 0, "Empty invoice");
        invoice["url"] = "/api/orders/" + number() + "/invoices/" + invoice.at("filename").get<std::string>();
        data["paymentStatus"] = base.contains("paidOn") ? "paid" : base.value("paymentStatus", "unpaid");
    } else {
        data["paymentStatus"] = nullptr;
    }
    return data;
}

std::optional<Selection> Order::apply(const Selection &previous, Action action, std::string_view sku) const {
    if (previous.revision == INT_MAX)
        return std::nullopt;
    const auto current = view(previous);
    const auto &stage = current.at("stage");
    const auto revision = previous.revision + 1;
    switch (action) {
    case Action::choose:
        if ((stage == "choosing" || stage == "review") && option(sku) && previous.sku != sku)
            return Selection{revision, std::string(sku), false};
        break;
    case Action::approve:
        if (stage == "review")
            return Selection{revision, previous.sku, true};
        break;
    case Action::reopen:
        if (stage == "approved" && previous.approved && current.at("paymentStatus") == "unpaid")
            return Selection{revision, {}, false};
        break;
    }
    return std::nullopt;
}

std::vector<std::string> Order::files() const {
    std::vector<std::string> names;
    if (!base.at("invoice").is_null())
        names.push_back(base.at("invoice").at("filename").get<std::string>());
    for (const auto &doc : documents)
        names.push_back(doc.at("filename").get<std::string>());
    return names;
}
