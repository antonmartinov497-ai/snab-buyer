#pragma once

#include <map>
#include <memory>
#include <mutex>
#include <optional>
#include <string>
#include <sqlite3.h>
#include "workflow.h"

struct Buyer {
    std::string id;
    std::map<std::string, Selection> answers;

    Selection for_order(const std::string &number) const {
        auto it = answers.find(number);
        return it == answers.end() ? Selection{} : it->second;
    }
};

// Исходные данные общие, ответ относится к паре (посетитель, заявка).
class Sessions {
public:
    explicit Sessions(const char *filename);
    std::optional<Buyer> find(const std::string &id);
    Buyer create();
    bool save(const std::string &id, const std::string &number, const Selection &answer);

private:
    std::unique_ptr<sqlite3, decltype(&sqlite3_close)> db{nullptr, sqlite3_close};
    std::mutex mutex;
};
