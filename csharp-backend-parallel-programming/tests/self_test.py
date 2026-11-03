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
        "ReaderWriterLockSlim",
        "Barrier",
        "Partitioner",
        "async void",
        "CancellationToken",
        "BackgroundService",
        "禁止",
    )
    missing = [item for item in required if item not in skill]
    dotnet_samples = (root / "references" / "dotnet-parallel-samples.md").read_text(encoding="utf-8")
    if "Task.WhenAll" not in reference or "SemaphoreSlim" not in reference or "valueFactory" not in reference:
        missing.append("reference coverage")
    if "LowestBreakIteration" not in dotnet_samples or "WithCancellation" not in dotnet_samples:
        missing.append("parallel sample coverage")
    if missing:
        raise SystemExit("missing: " + ", ".join(missing))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
