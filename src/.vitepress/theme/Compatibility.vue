<script setup lang="ts">
// The versions that work together, newest set first, as compatibility.json lists them and its test proves them.
import table from "../../../compatibility.json";

const pages: Record<string, (name: string, version: string) => string> = {
  "crates.io": (name, version) => `https://crates.io/crates/${name}/${version}`,
  npm: (name, version) => `https://www.npmjs.com/package/${name}/v/${version}`,
  PyPI: (name, version) => `https://pypi.org/project/${name}/${version}/`,
};
</script>

<template>
  <section v-for="(set, index) in table.sets" :key="index" class="vf-set">
    <p class="vf-set-formats">
      <span v-for="format in set.formats" :key="format.name">{{ format.name }} {{ format.version }}</span>
    </p>
    <table>
      <thead>
        <tr><th>Piece</th><th>Package</th><th>Version</th></tr>
      </thead>
      <tbody>
        <tr v-for="item in set.packages" :key="item.name">
          <td>{{ item.piece }}</td>
          <td><code>{{ item.name }}</code> <span class="vf-registry">{{ item.registry }}</span></td>
          <td><a :href="pages[item.registry](item.name, item.version)">{{ item.version }}</a></td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
