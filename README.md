# Wordpress Mail Plugin

A GZAC plugin that sends emails through the DenHaag Wordpress Mail service.

## Getting started

Follow the [Getting Started](documentation/getting-started.md) guide for setup and development instructions.

## Documentation

- [Getting Started](documentation/getting-started.md) — setup and development instructions
- [Example Application](documentation/example-application.md) — running the example app locally
- [Wordpress Mail Plugin](documentation/plugin.md) — plugin implementation included in this repository
- [Release notes](documentation/release-notes.md) — versiegeschiedenis en wijzigingen

## External plugin

`external-plugin/` holds a first version of this plugin as a Valtimo external plugin
(`ritense.wordpress-mail`, WebAssembly). It provides the shared mail contract `nl.gzac.mail@1`
(`send-rendered` and `send-template`) and a direct `send-mail` action. It does not apply GZAC's mail
filters and does not send attachments. See
[WordPress-mail als externe plugin](documentation/externe-plugin.md) (Dutch) for installation and
settings, and [external-plugin/README.md](external-plugin/README.md) for building.

## Contact

Ayub Abdulkader (Ritense)
