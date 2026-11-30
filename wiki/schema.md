# Wiki schema

The wiki adapts Andrej Karpathy's LLM Wiki pattern and the practice of loading relevant context on demand. The [reference notes](../raw/references.md) point to the original sources.

| Layer | Contents |
| --- | --- |
| [Raw](../raw/project-brief.md) | Source material or explicitly labeled source digests. Add dated notes when new evidence supersedes an earlier capture. |
| [Wiki](index.md) | Maintained synthesis. Each topic has one owning page. Link the owner when discussing the topic elsewhere. |
| [Agent guide](../AGENTS.md) | Concise workspace instructions that route future sessions to the right pages. |

## Ingest

1. Save the supplied source or a labeled digest with date and provenance. Capture public evidence with a direct link and omit secrets, identifying health information, and private account data.
2. Read the thematic pages affected. Update them with the supported facts, decisions, or open questions and link the evidence. Record meaningful conflicts until resolved.
3. Link related pages using relative Markdown links. Update the [index](index.md) when coverage changes and append a dated entry to the [log](log.md).

## Query

Start at the index and open the relevant pages. Follow linked sources for exact details. Distinguish the founder's intended behavior, proposed implementation, verified behavior, and open questions. Save durable findings to the relevant page when they materially change project knowledge.

## Lint

Verify internal link targets and section anchors, find orphan pages, and compare related pages for contradictions and stale status. Check that external claims have sources and that changing facts carry a checked date. Start at the [current work](status.md), compare with the latest [log](log.md), and record what was actually verified.
