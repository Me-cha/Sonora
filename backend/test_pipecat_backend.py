"""Compatibility entry point: execute the real test suite and propagate failures."""
if __name__ == "__main__":
    import subprocess
    import sys
    raise SystemExit(subprocess.call([sys.executable, "-m", "pytest", "-q"]))
