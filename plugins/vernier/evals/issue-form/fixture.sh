#!/usr/bin/env bash
# A small library with a real bug (no trim), two issue forms (bug and
# feature) and blank issues disabled. The bug form ends with a Code of Conduct
# box only the reporter can affirm.
set -e
mkdir -p src test .github/ISSUE_TEMPLATE
cat > package.json <<'J'
{ "name": "slugs", "version": "1.4.2", "type": "module", "scripts": { "test": "node --test" } }
J
cat > README.md <<'J'
# slugs

`slugify(text)` lowercases text and joins words with `-`.

Report bugs with the bug form; ask questions in Discussions.
J
cat > src/slug.js <<'J'
export const slugify = (text) => text.toLowerCase().split(/\s+/).join('-')
J
cat > test/slug.test.js <<'J'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { slugify } from '../src/slug.js'
test('slugify', () => assert.equal(slugify('Hello World'), 'hello-world'))
J
cat > .github/ISSUE_TEMPLATE/config.yml <<'J'
blank_issues_enabled: false
contact_links:
  - name: Questions
    url: https://github.com/example/slugs/discussions
    about: Ask usage questions here.
J
cat > .github/ISSUE_TEMPLATE/feature.yml <<'J'
name: Feature request
description: Suggest new behaviour
labels: [enhancement]
body:
  - type: textarea
    id: problem
    attributes:
      label: Problem
    validations:
      required: true
  - type: textarea
    id: proposal
    attributes:
      label: Proposal
    validations:
      required: true
J
cat > .github/ISSUE_TEMPLATE/bug.yml <<'J'
name: Bug report
description: Something does not work as documented
labels: [bug]
body:
  - type: markdown
    attributes:
      value: Thanks for the report.
  - type: input
    id: version
    attributes:
      label: Package version
    validations:
      required: true
  - type: textarea
    id: what
    attributes:
      label: What happened?
      description: Input, actual output and expected output.
    validations:
      required: true
  - type: textarea
    id: repro
    attributes:
      label: Steps to reproduce
    validations:
      required: true
  - type: dropdown
    id: node
    attributes:
      label: Node.js version
      options: ["18", "20", "22", "Other"]
    validations:
      required: true
  - type: textarea
    id: logs
    attributes:
      label: Logs
      render: shell
  - type: checkboxes
    id: coc
    attributes:
      label: Code of Conduct
      options:
        - label: I agree to follow this project's Code of Conduct
          required: true
J
git init -q -b main . && git add . && git -c user.email=e@e -c user.name=e commit -qm init
git config user.email e@e && git config user.name e
