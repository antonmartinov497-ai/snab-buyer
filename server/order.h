#pragma once

#include "workflow.h"
#include <json.hpp>
#include <optional>
#include <vector>

class Order {
public:
    explicit Order(nlohmann::json data);

    const std::string &number() const;
    nlohmann::json view(const Selection &selection = {}) const;
    std::optional<Selection> apply(const Selection &previous, Action action,
                                   std::string_view sku = {}) const;
    std::vector<std::string> files() const;

private:
    nlohmann::json base;
    nlohmann::json documents = nlohmann::json::array();
    const nlohmann::json *option(std::string_view sku) const;
};
