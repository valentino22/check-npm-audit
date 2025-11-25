# check-npm-audit

This repository contains a small utility for checking a Node.js project for specific npm packages.

- `check-npm.js` – a Node.js script that scans a target project’s dependency manifests and lockfiles.
- `list.txt` – a newline-separated list of npm package names to flag.

## Usage

1. Ensure you have Node.js installed.
2. Edit `list.txt` to contain one npm package name per line.
3. From this directory, run the script against a target project directory, for example:

   node check-npm.js /path/to/target/project list.txt

4. Review the script’s output to see which packages from `list.txt` are present in the target project.
