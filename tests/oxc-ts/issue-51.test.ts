import { thisPlugin, classnamesPluginOptions, testEach } from '../adaptor';
import type { Fixture } from '../settings';
import { baseOptions } from '../settings';

const options = {
  ...baseOptions,
  parser: 'oxc-ts',
};

const input = `
const a   =   1;
function f() {
  const b    =    2;
  return b;
}
`;
const output = `
const a   =   1;
function f() {
  const b = 2;
  return b;
}
`;
const rangeStart = input.indexOf('const b');
const rangeEnd = input.indexOf('return b');

const fixtures: Fixture[] = [
  {
    name: 'issue #51 - range formatting does not throw (1) - zero plugin',
    input,
    output,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      rangeStart,
      rangeEnd,
    },
  },
  {
    name: 'issue #51 - range formatting does not throw (2) - single plugin',
    input,
    output,
    options: {
      plugins: ['@prettier/plugin-oxc', 'prettier-plugin-classnames', thisPlugin],
      ...classnamesPluginOptions,
      rangeStart,
      rangeEnd,
    },
  },
];

testEach(fixtures, options);
