import { thisPlugin, getRange, noopPlugin, testEach, testEquivalenceEach } from '../adaptor';
import type { Fixture } from '../settings';
import { baseOptions } from '../settings';

const options = {
  ...baseOptions,
  parser: 'vue',
};

const input = `<script setup>
const   name =   'x';
const   other =   'y';
</script>

<template>
  <div class="container">
    <section>
      <p   class="p-4 flex font-bold"   v-if="show">Hello   {{ name }}</p>
      <span>other</span>
    </section>
  </div>
</template>
`;

const equivalenceFixtures: Parameters<typeof testEquivalenceEach>[0] = [
  {
    name: 'range formatting without other plugins is the same as Prettier (1) - template',
    input,
    options: {
      plugins: [thisPlugin],
      ...getRange(input, '<p', '</p>'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (2) - script',
    input,
    options: {
      plugins: [thisPlugin],
      ...getRange(input, 'const', "'x';"),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (3) - a plugin that changes nothing',
    input,
    options: {
      plugins: [noopPlugin, thisPlugin],
      ...getRange(input, '<p', '</p>'),
    },
  },
];

testEquivalenceEach(equivalenceFixtures, options);

const fixtures: Fixture[] = [
  {
    name: 'range formatting with other plugins (1) - prettier-plugin-tailwindcss',
    input,
    output: `<script setup>
const name = "x";
const other = "y";
</script>

<template>
  <div class="container">
    <section>
      <p class="flex p-4 font-bold" v-if="show">Hello {{ name }}</p>
      <span>other</span>
    </section>
  </div>
</template>`,
    options: {
      plugins: ['prettier-plugin-tailwindcss', thisPlugin],
      ...getRange(input, '<p', '</p>'),
    },
  },
];

testEach(fixtures, options);
