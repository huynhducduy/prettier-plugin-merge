import { thisPlugin, classnamesPluginOptions, getRange, testEach } from '../adaptor';
import type { Fixture } from '../settings';
import { baseOptions } from '../settings';

const options = {
  ...baseOptions,
  parser: 'angular',
};

const input = `<div>
<p   class="p-4 flex">x</p>
<p   *ngIf="b">y</p>
</div>
`;
const range = getRange(input, '<p', '</p>');

const fixtures: Fixture[] = [
  {
    name: 'range formatting does nothing because Prettier does not support it for this parser (1) - zero plugin',
    input,
    output: input,
    options: {
      plugins: [thisPlugin],
      ...range,
    },
  },
  {
    name: 'range formatting does nothing because Prettier does not support it for this parser (2) - prettier-plugin-classnames',
    input,
    output: input,
    options: {
      plugins: ['prettier-plugin-classnames', thisPlugin],
      ...classnamesPluginOptions,
      ...range,
    },
  },
  {
    name: 'range formatting does nothing because Prettier does not support it for this parser (3) - prettier-plugin-tailwindcss',
    input,
    output: input,
    options: {
      plugins: ['prettier-plugin-tailwindcss', thisPlugin],
      ...range,
    },
  },
];

testEach(fixtures, options);
