// Run with: node --test tests/run-tests.mjs   (or: node tests/run-tests.mjs)
// Zero dependencies: node:test + node:assert only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defineTests } from './suite.mjs';

defineTests(test, assert);
