import { thisPlugin, classnamesPluginOptions, getRange, testEach } from '../adaptor';
import type { Fixture } from '../settings';
import { baseOptions } from '../settings';

const options = {
  ...baseOptions,
  parser: 'svelte',
};

const input = `<script>
let a   =   1;
</script>

<div>
<p   class="p-4 flex">x</p>
</div>
`;
const range = getRange(input, 'let a', '</p>');

const fixtures: Fixture[] = [
  {
    name: 'range formatting does nothing because Prettier does not support it for this parser (1) - zero plugin',
    input,
    output: input,
    options: {
      plugins: ['prettier-plugin-svelte', thisPlugin],
      ...range,
    },
  },
  {
    name: 'range formatting does nothing because Prettier does not support it for this parser (2) - prettier-plugin-classnames',
    input,
    output: input,
    options: {
      plugins: ['prettier-plugin-svelte', 'prettier-plugin-classnames', thisPlugin],
      ...classnamesPluginOptions,
      ...range,
    },
  },
  {
    name: 'range formatting does nothing because Prettier does not support it for this parser (3) - prettier-plugin-tailwindcss',
    input,
    output: input,
    options: {
      plugins: ['prettier-plugin-svelte', 'prettier-plugin-tailwindcss', thisPlugin],
      ...range,
    },
  },
];

testEach(fixtures, options);
