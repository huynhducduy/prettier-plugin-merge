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
const rangeStart = input.indexOf('const b');
const rangeEnd = input.indexOf('return b');

// Range formatting is not supported yet (#21), so the input is returned unchanged.
const fixtures: Fixture[] = [
  {
    name: 'issue #51 - range formatting does not throw (1) - zero plugin',
    input,
    output: input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      rangeStart,
      rangeEnd,
    },
  },
  {
    name: 'issue #51 - range formatting does not throw (2) - single plugin',
    input,
    output: input,
    options: {
      plugins: ['@prettier/plugin-oxc', 'prettier-plugin-classnames', thisPlugin],
      ...classnamesPluginOptions,
      rangeStart,
      rangeEnd,
    },
  },
];

testEach(fixtures, options);
