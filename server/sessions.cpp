#include "sessions.h"
#include <stdexcept>

namespace {
class Query {
    sqlite3 *db;
    std::unique_ptr<sqlite3_stmt, decltype(&sqlite3_finalize)> stmt{nullptr, sqlite3_finalize};

    void check(int result) const {
        if (result != SQLITE_OK)
            throw std::runtime_error(sqlite3_errmsg(db));
    }

public:
    Query(sqlite3 *connection, const char *sql) : db(connection) {
        sqlite3_stmt *raw = nullptr;
        check(sqlite3_prepare_v2(db, sql, -1, &raw, nullptr));
        stmt.reset(raw);
    }

    void bind(int index, std::string_view value) {
        check(sqlite3_bind_text64(stmt.get(), index, value.data(), value.size(), SQLITE_TRANSIENT,
                                  SQLITE_UTF8));
    }

    void bind(int index, int value) { check(sqlite3_bind_int(stmt.get(), index, value)); }

    bool step() {
        const int result = sqlite3_step(stmt.get());
        if (result == SQLITE_ROW)
            return true;
        if (result == SQLITE_DONE)
            return false;
        throw std::runtime_error(sqlite3_errmsg(db));
    }

    std::string text(int column) const {
        const auto *value = sqlite3_column_text(stmt.get(), column);
        return value ? reinterpret_cast<const char *>(value) : "";
    }

    int integer(int column) const { return sqlite3_column_int(stmt.get(), column); }
};
} // namespace

Sessions::Sessions(const char *filename) {
    sqlite3 *raw = nullptr;
    const auto status = sqlite3_open(filename, &raw);
    db.reset(raw);
    if (status != SQLITE_OK)
        throw std::runtime_error("Cannot open database");
    sqlite3_busy_timeout(raw, 3000);
    Query(raw, "PRAGMA foreign_keys=ON").step();
    Query(raw, R"(
        CREATE TABLE IF NOT EXISTS visitors (
            id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
            created INTEGER NOT NULL DEFAULT (unixepoch())
        ) STRICT
    )").step();
    Query(raw, "CREATE INDEX IF NOT EXISTS visitors_created ON visitors(created)").step();
    Query(raw, R"(
        CREATE TABLE IF NOT EXISTS answers (
            visitor TEXT REFERENCES visitors(id) ON DELETE CASCADE,
            number TEXT NOT NULL,
            revision INTEGER NOT NULL CHECK (revision > 0),
            sku TEXT,
            approved INTEGER NOT NULL CHECK (approved IN (0,1)),
            PRIMARY KEY (visitor, number)
        ) STRICT
    )").step();
}

std::optional<Buyer> Sessions::find(const std::string &id) {
    if (id.empty())
        return std::nullopt;
    std::lock_guard lock(mutex);
    Query query(db.get(), R"(
        SELECT a.number, a.revision, a.sku, a.approved
        FROM visitors v LEFT JOIN answers a ON a.visitor = v.id
        WHERE v.id = ? AND v.created > unixepoch()-86400
    )");
    query.bind(1, id);
    if (!query.step())
        return std::nullopt;
    Buyer buyer{id, {}};
    do {
        const auto number = query.text(0);
        if (!number.empty())
            buyer.answers.emplace(number, Selection{query.integer(1), query.text(2), query.integer(3) != 0});
    } while (query.step());
    return buyer;
}

Buyer Sessions::create() {
    std::lock_guard lock(mutex);
    Query(db.get(), "DELETE FROM visitors WHERE created <= unixepoch()-86400").step();
    Query query(db.get(), "INSERT INTO visitors DEFAULT VALUES RETURNING id");
    if (!query.step())
        throw std::runtime_error("Session creation failed");
    Buyer buyer{query.text(0), {}};
    query.step();
    return buyer;
}

bool Sessions::save(const std::string &id, const std::string &number, const Selection &answer) {
    std::lock_guard lock(mutex);
    // Сравниваем версию и пишем одним запросом, включая самый первый выбор из двух вкладок.
    Query query(db.get(), R"(
        INSERT INTO answers(visitor, number, revision, sku, approved)
        SELECT ?1, ?2, ?3, ?4, ?5
        FROM visitors v LEFT JOIN answers a ON a.visitor=v.id AND a.number=?2
        WHERE v.id=?1 AND v.created > unixepoch()-86400 AND COALESCE(a.revision,0) = ?3-1
        ON CONFLICT(visitor, number) DO UPDATE SET
            revision=excluded.revision, sku=excluded.sku, approved=excluded.approved
        RETURNING revision
    )");
    query.bind(1, id);
    query.bind(2, number);
    query.bind(3, answer.revision);
    if (!answer.sku.empty())
        query.bind(4, answer.sku);
    query.bind(5, answer.approved ? 1 : 0);
    if (!query.step())
        return false;
    query.step();
    return true;
}
