#include "order.h"
#include "sessions.h"
#include <fstream>
#include <iostream>
#include <stdexcept>

using nlohmann::json;

void check(bool value, const char *message) {
    if (!value)
        throw std::runtime_error(message);
}

json fixture() {
    std::ifstream file("data/order.json");
    return json::parse(file);
}

json extra(int index) {
    std::ifstream file("data/extra-orders.json");
    auto data = json::parse(file).at(index);
    data["currency"] = "RUB";
    data["payer"] = fixture().at("payer");
    return data;
}

void totals() {
    const auto data = Order(fixture()).view();
    check(data.at("totalKopecks") == 13178600, "wrong total");
    check(data.at("processedCount") == 9, "wrong count");
    check(data.at("stage") == "matching", "invoice does not mean approved");
    check(data.at("items").at(9).at("lineTotalKopecks").is_null(), "unexpected price");
    const auto paid = Order(extra(2)).view();
    check(paid.at("stage") == "approved" && paid.at("paymentStatus") == "paid", "paid order lost");
}

void pending() {
    const auto data = Order(extra(1)).view();
    check(data.at("stage") == "received", "not received");
    check(data.at("invoice").is_null() && data.at("totalKopecks").is_null(), "invoice leaked");
    for (const auto &item : data.at("items"))
        check(item.at("status") == "pending" && item.at("supplierName").is_null(), "offer leaked");
    // У той же заявки появилось одно предложение. Этап должен поменяться без записи статуса.
    auto changed = extra(1);
    auto &item = changed["items"][0];
    item["supplierName"] = "Труба DN160";
    item["supplierSku"] = "TEST";
    item["unitPriceKopecks"] = 100;
    const auto fresh = Order(changed).view();
    check(fresh.at("stage") == "matching" && fresh.at("processedCount") == 1, "stage is static");
}

void invalid() {
    auto reject = [](auto edit) {
        auto data = fixture();
        edit(data);
        try {
            Order order(data);
        } catch (const std::runtime_error &) {
            return;
        }
        throw std::runtime_error("invalid order accepted");
    };
    reject([](json &data) { data["items"][0]["quantity"] = 0; });
    reject([](json &data) { data["items"][0]["unitPriceKopecks"] = -1; });
    reject([](json &data) { data["items"][0]["unitPriceKopecks"] = 1.25; });
    reject([](json &data) { data["items"][0]["quantity"] = 9007199254740991LL; });
    reject([](json &data) { data["items"][9]["lineTotalKopecks"] = 0; });
    reject([](json &data) { data["items"][2]["id"] = 2; });
    reject([](json &data) { data["totalKopecks"] = 13200000; });
}

void transition() {
    const Order order(extra(0));
    check(order.view().at("stage") == "choosing", "expected choice");
    check(!order.apply({}, Action::approve), "premature approval");
    check(!order.apply({}, Action::choose, "wrong"), "foreign SKU");
    const auto first = order.apply({}, Action::choose, "OK-110-R").value();
    const auto proposal = order.view(first);
    check(proposal.at("totalKopecks") == 1880000 && proposal.at("stage") == "review", "wrong first total");
    check(proposal.at("invoice").is_null(), "early invoice");
    const auto second = order.apply(first, Action::choose, "OK-110-Z").value();
    check(order.view(second).at("totalKopecks") == 2114200, "wrong second total");
    const auto done = order.apply(second, Action::approve).value();
    const auto approved = order.view(done);
    check(approved.at("stage") == "approved" && approved.at("paymentStatus") == "unpaid", "approval");
    check(approved.at("invoice").at("filename") == "invoice-853947-2.pdf", "wrong invoice");
    check(!order.apply(done, Action::choose, "OK-110-R"), "changed approved order");
    const auto reopened = order.view(order.apply(done, Action::reopen).value());
    check(reopened.at("invoice").is_null() && reopened.at("stage") == "choosing", "invoice still active");
    check(!Order(extra(2)).apply({}, Action::reopen), "paid order reopened");
}

void stale() {
    Sessions sessions(":memory:");
    auto a = sessions.create();
    auto b = sessions.create();
    check(sessions.save(a.id, "1", {1, "A", false}), "first choice failed");
    check(!sessions.save(a.id, "1", {1, "B", false}), "stale write accepted");
    check(sessions.save(a.id, "2", {1, "C", false}), "another order rejected");
    check(sessions.save(a.id, "1", {2, "A", true}), "approval failed");
    auto buyer = sessions.find(a.id).value();
    check(buyer.for_order("1").approved && buyer.for_order("1").sku == "A", "lost approval");
    check(buyer.for_order("2").sku == "C", "order state mixed");
    check(sessions.find(b.id)->answers.empty(), "unrelated session changed");
}

int main(int argc, char **argv) try {
    if (argc != 2)
        return 2;
    const std::string_view test(argv[1]);
    if (test == "totals")
        totals();
    else if (test == "pending")
        pending();
    else if (test == "invalid")
        invalid();
    else if (test == "transition")
        transition();
    else if (test == "stale")
        stale();
    else
        return 2;
} catch (const std::exception &e) {
    std::cerr << e.what() << '\n';
    return 1;
}
