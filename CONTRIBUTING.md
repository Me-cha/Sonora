# Contributing to Sonora

Use [GitHub Issues](https://github.com/Me-cha/Sonora/issues) to report bugs or
suggest features. For a bug, include your OS, the commit or version you ran,
the steps to reproduce, and what you expected. Include relevant logs with
credentials, phone numbers, and private transcripts removed.

## Develop locally

Follow the [setup guide](README.md#quick-start). The [frontend guide](frontend/README.md)
explains how to run Vite alongside the Docker backend. See the [backend guide](backend/README.md)
for the API and provider configuration.

Before opening a pull request, run the checks for the areas you changed:

```bash
./scripts/test_all.sh
(cd frontend && npm ci && npm run lint && npm run build)
```

Keep pull requests focused. Explain the behavior you changed and how you checked
it. For UI changes, include a screenshot using sample data. Contributions are
distributed under the [MIT License](LICENSE). See the [community guidelines](CODE_OF_CONDUCT.md)
and the [security policy](SECURITY.md).
