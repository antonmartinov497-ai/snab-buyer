#pragma once

#include <cstddef>
#include <string>
#include <string_view>

enum class Stage { received, matching, choosing, review, approved };

constexpr std::string_view name(Stage stage) {
    switch (stage) {
    case Stage::received:
        return "received";
    case Stage::matching:
        return "matching";
    case Stage::choosing:
        return "choosing";
    case Stage::review:
        return "review";
    case Stage::approved:
        return "approved";
    }
    return {};
}

// Этап нельзя передать из браузера. Он зависит от предложений и решения покупателя.
constexpr Stage processing_stage(std::size_t total, std::size_t offered, bool needs_choice,
                                 bool confirmed) {
    if (!offered)
        return Stage::received;
    if (offered < total)
        return Stage::matching;
    if (needs_choice)
        return Stage::choosing;
    return confirmed ? Stage::approved : Stage::review;
}

struct Selection {
    int revision = 0;
    std::string sku;
    bool approved = false;
};

enum class Action { choose, approve, reopen };
