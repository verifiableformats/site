<script setup>
import { ref } from "vue";
import { FAMILY_PROMPT } from "./family-prompt.ts";

const copied = ref(false);
let timer;

async function copy() {
  try {
    await navigator.clipboard.writeText(FAMILY_PROMPT);
  } catch {
    // Without the clipboard, the text is selected so the person can copy it.
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("vf-prompt"));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return;
  }
  copied.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => (copied.value = false), 2000);
}
</script>

<template>
  <figure class="vf-prompt">
    <div class="vf-prompt-box">
      <pre id="vf-prompt" tabindex="0">{{ FAMILY_PROMPT }}</pre>
      <button
        type="button"
        :class="{ copied }"
        :aria-label="copied ? 'Copied' : 'Copy the prompt'"
        :title="copied ? 'Copied' : 'Copy the prompt'"
        @click="copy"
      >
        <svg v-if="!copied" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15V6a2 2 0 0 1 2-2h8" />
        </svg>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
      </button>
    </div>
    <figcaption>
      Paste this into your agent before you ask it for work. It tells the agent where the rules are, and to check every
      file before giving it to you.
    </figcaption>
  </figure>
</template>
