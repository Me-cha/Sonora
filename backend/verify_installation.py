"""Validate installed dependency consistency and import every configured provider."""
import importlib
import subprocess
import sys
from importlib.metadata import version
from core.services.catalog import SPECS

def main():
    subprocess.run([sys.executable, "-m", "pip", "check"], check=True)
    print("Pipecat:", version("pipecat-ai"))
    for module, class_name, _ in sorted(set(SPECS.values()), key=lambda value: value[0]):
        getattr(importlib.import_module("pipecat.services." + module), class_name)
        print("Imported", class_name)
    from core.pipeline.runtime import AgentRuntime
    print("Runtime imports OK")

if __name__ == "__main__":
    main()
