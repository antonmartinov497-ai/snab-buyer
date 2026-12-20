#include <httplib.h>
#include "order.h"
#include "sessions.h"
#include <climits>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <regex>
#include <set>
#include <utility>

using httplib::Request;
using httplib::Response;
using nlohmann::json;

namespace {
std::string session_id(const Request &req) {
    static const std::regex cookie(R"((?:^|;\s*)snab=([0-9a-f]{32})(?:;|$))");
    std::smatch match;
    auto header = req.get_header_value("Cookie");
    return std::regex_search(header, match, cookie) ? match[1].str() : "";
}

void reply(Response &res, const json &payload, int status = 200) {
    res.status = status;
    res.set_content(payload.dump(), "application/json; charset=utf-8");
}

void message(Response &res, int status, const char *text) {
    reply(res, {{"error", text}}, status);
}
json load_data(const char *path) {
    std::ifstream input(path);
    if (!input)
        throw std::runtime_error(std::string("Missing file: ") + path);
    return json::parse(input);
}

std::vector<Order> load_orders() {
    auto original = load_data("data/order.json");
    auto extras = load_data("data/extra-orders.json");
    std::vector<Order> orders;
    orders.emplace_back(original);
    std::set<std::string> numbers{orders.front().number()};
    for (auto &row : extras) {
        row["payer"] = original.at("payer");
        row["currency"] = original.at("currency");
        orders.emplace_back(std::move(row));
        if (!numbers.insert(orders.back().number()).second)
            throw std::runtime_error("Duplicate order number");
    }
    return orders;
}

std::map<std::string, std::string> load_files(const std::vector<Order> &orders) {
    std::map<std::string, std::string> files;
    for (const auto &order : orders)
        for (const auto &file : order.files()) {
            std::ifstream input("data/" + file, std::ios::binary);
            std::string pdf{std::istreambuf_iterator<char>(input), {}};
            if (!pdf.starts_with("%PDF-") || !files.emplace(file, std::move(pdf)).second)
                throw std::runtime_error("Missing or repeated PDF: " + file);
        }
    return files;
}

// Vite добавляет хеш к имени файла. Данные заявок и PDF сюда не попадают.
httplib::Server::HandlerResponse serve_asset(const Request &req, Response &res) {
    using Result = httplib::Server::HandlerResponse;
    static const std::regex asset(R"(/assets/[A-Za-z0-9_-]+\.(js|css|woff2|svg))");
    static const std::regex gzip(R"((^|,)\s*gzip\s*(,|$))", std::regex::icase);
    if ((req.method != "GET" && req.method != "HEAD") || !std::regex_match(req.path, asset))
        return Result::Unhandled;

    const auto path = "dist" + req.path;
    if (!std::filesystem::is_regular_file(path))
        return Result::Unhandled;
    res.headers.erase("Cache-Control");
    res.set_header("Cache-Control", "public, max-age=31536000, immutable");
    if (path.ends_with(".js") || path.ends_with(".css")) {
        res.set_header("Vary", "Accept-Encoding");
        if (std::regex_search(req.get_header_value("Accept-Encoding"), gzip) &&
            std::filesystem::is_regular_file(path + ".gz")) {
            res.set_file_content(path + ".gz", path.ends_with(".js") ? "text/javascript" : "text/css");
            res.set_header("Content-Encoding", "gzip");
            return Result::Handled;
        }
    }
    return Result::Unhandled;
}
} // namespace

int main() try {
    const char *db = std::getenv("DB_PATH");
    const char *port = std::getenv("PORT");
    const char *host = std::getenv("HOST");
    const auto orders = load_orders();
    const auto files = load_files(orders);
    Sessions sessions(db ? db : "snab.sqlite");

    httplib::Server server;
    server.new_task_queue = [] { return new httplib::ThreadPool(4); };
    server.set_payload_max_length(2048);
    server.set_default_headers(
        {{"Cache-Control", "no-store"},
         {"X-Content-Type-Options", "nosniff"},
         {"Referrer-Policy", "no-referrer"},
         {"Content-Security-Policy", "default-src 'self'; img-src 'self' data:; style-src 'self' "
                                     "'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
    server.set_exception_handler([](const Request &, Response &res, std::exception_ptr error) {
        try {
            std::rethrow_exception(error);
        } catch (const std::exception &e) {
            std::cerr << e.what() << '\n';
        } catch (...) {
        }
        message(res, 500, "Ошибка сервера. Повторите попытку.");
    });

    auto by_number = [&](const std::string &number) -> const Order * {
        for (const auto &order : orders)
            if (order.number() == number)
                return &order;
        return nullptr;
    };
    server.Get("/api/orders", [&](const Request &req, Response &res) {
        auto buyer = sessions.find(session_id(req));
        if (!buyer) {
            buyer = sessions.create();
            std::string cookie = "snab=" + buyer->id + "; Path=/; Max-Age=86400; HttpOnly; SameSite=Strict";
            if (std::getenv("SECURE_COOKIE"))
                cookie += "; Secure";
            res.set_header("Set-Cookie", cookie);
        }
        auto result = json::array();
        for (const auto &order : orders)
            result.push_back(order.view(buyer->for_order(order.number())));
        reply(res, result);
    });

    server.Get("/api/orders/:number/invoices/:file", [&](const Request &req, Response &res) {
        const auto buyer = sessions.find(session_id(req));
        const auto *order = by_number(req.path_params.at("number"));
        if (!buyer || !order)
            return message(res, 404, "Счёт не найден.");
        const auto invoice = order->view(buyer->for_order(order->number())).at("invoice");
        const auto &file = req.path_params.at("file");
        if (invoice.is_null() || invoice.at("filename") != file)
            return message(res, 404, "Счёт недоступен.");
        res.set_header("Content-Disposition", "attachment; filename=\"" + file + "\"");
        res.set_content(files.at(file), "application/pdf");
    });

    auto update = [&](const Request &req, Response &res, Action action) {
        const auto *order = by_number(req.path_params.at("number"));
        if (!order)
            return message(res, 404, "Заявка не найдена.");
        const auto content = req.get_header_value("Content-Type");
        if (content.substr(0, content.find(';')) != "application/json")
            return message(res, 415, "Ожидается JSON.");
        const bool choosing = action == Action::choose;
        const auto body = json::parse(req.body, nullptr, false);
        if (!body.is_object() || body.size() != (choosing ? 2u : 1u) ||
            !body.contains("revision") || !body.at("revision").is_number_unsigned() ||
            body.at("revision") > INT_MAX ||
            (choosing && (!body.contains("sku") || !body.at("sku").is_string())))
            return message(res, 400, "Проверьте параметры запроса.");
        const auto buyer = sessions.find(session_id(req));
        if (!buyer)
            return message(res, 409, "Сессия истекла. Обновите данные.");
        const auto previous = buyer->for_order(order->number());
        if (previous.revision != body.at("revision"))
            return message(res, 409, "Заявка изменилась в другой вкладке.");
        const auto next = order->apply(previous, action, body.value("sku", ""));
        if (!next)
            return message(res, 422, "Этот выбор недоступен для текущей заявки.");
        const auto result = order->view(*next);
        if (!sessions.save(buyer->id, order->number(), *next))
            return message(res, 409, "Заявка изменилась. Обновите данные.");
        reply(res, result);
    };

    server.Put("/api/orders/:number/choice",
               [&](const Request &req, Response &res) { update(req, res, Action::choose); });
    server.Post("/api/orders/:number/approve",
                [&](const Request &req, Response &res) { update(req, res, Action::approve); });
    server.Post("/api/orders/:number/reopen",
                [&](const Request &req, Response &res) { update(req, res, Action::reopen); });
    server.Get("/health", [](const Request &, Response &res) { reply(res, {{"ok", true}}); });

    server.set_pre_routing_handler(serve_asset);
    server.set_mount_point("/", "dist");
    const auto address = host ? host : "127.0.0.1";
    const auto number = port ? std::stoi(port) : 8080;
    std::cout << "http://" << address << ":" << number << std::endl;
    if (!server.listen(address, number))
        throw std::runtime_error("Cannot start HTTP server");
} catch (const std::exception &e) {
    std::cerr << e.what() << '\n';
    return 1;
}
