package com.ossdigest.service;

import com.ossdigest.model.RepoEvent;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class EventFilterService {

    private static final Set<String> HIGH_SIGNAL_LABELS = Set.of(
            "breaking", "security", "feature", "performance"
    );

    private static final List<String> NOISE_PATTERNS = List.of(
            "dependabot",
            "renovate",
            "github-actions",
            "[bot]",
            "chore:",
            "chore(",
            "ci:",
            "ci(",
            "build(deps)",
            "fix typo",
            "docs: typo"
    );

    public List<RepoEvent> filterAndRank(List<RepoEvent> events) {
        return events.stream()
                .filter(this::isSignal)
                .sorted(Comparator
                        .comparingInt((RepoEvent e) -> priority(e.getEventType()))
                        .thenComparing(RepoEvent::getPublishedAt, Comparator.reverseOrder()))
                .toList();
    }

    public boolean isSignal(RepoEvent event) {
        if (event.getEventType() == RepoEvent.EventType.SECURITY
                || event.getEventType() == RepoEvent.EventType.RELEASE) {
            return true;
        }

        String labels = event.getLabelsJson() != null
                ? event.getLabelsJson().toLowerCase(Locale.ROOT)
                : "";
        if (labels.contains("\"bot\"")) {
            return false;
        }
        for (String highLabel : HIGH_SIGNAL_LABELS) {
            if (labels.contains(highLabel)) {
                return true;
            }
        }

        String title = event.getTitle() != null
                ? event.getTitle().toLowerCase(Locale.ROOT)
                : "";
        for (String noise : NOISE_PATTERNS) {
            if (title.contains(noise)) {
                return false;
            }
        }

        return true;
    }

    private int priority(RepoEvent.EventType type) {
        return switch (type) {
            case SECURITY -> 0;
            case RELEASE -> 1;
            case PR -> 2;
            case ISSUE -> 3;
        };
    }
}
