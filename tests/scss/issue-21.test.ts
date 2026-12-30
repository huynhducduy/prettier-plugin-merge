import { thisPlugin, braceStylePluginOptions, getRange, testEach } from '../adaptor';
import type { Fixture } from '../settings';
import { baseOptions } from '../settings';

const options = {
  ...baseOptions,
  parser: 'scss',
};

const input = `a{color:red; .b {c:d}}
b  {  color :  blue }
.c{
  @apply   p-4 flex;
}
`;
const range = getRange(input, 'b  {', 'blue }');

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
    name: 'range formatting does nothing because Prettier does not support it for this parser (2) - prettier-plugin-brace-style',
    input,
    output: input,
    options: {
      plugins: ['prettier-plugin-brace-style', thisPlugin],
      ...braceStylePluginOptions,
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
