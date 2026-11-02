from pathlib import Path


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    skill = (root / "SKILL.md").read_text(encoding="utf-8")
    reference = (root / "references" / "parallel-patterns.md").read_text(encoding="utf-8")
    required = (
        "Task.WhenAll",
        "Parallel.ForEachAsync",
        "Channel<T>",
        "ConcurrentDictionary",
        "TryUpdate",
        "CancellationToken",
        "BackgroundService",
        "禁止",
    )
    missing = [item for item in required if item not in skill]
    if "Task.WhenAll" not in reference or "SemaphoreSlim" not in reference or "valueFactory" not in reference:
        missing.append("reference coverage")
    if missing:
        raise SystemExit("missing: " + ", ".join(missing))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
