// The family look on VitePress's default theme, the family's own components, and every section's components, each
// registered by the section's docs/components/index.ts.

import type { App, Component } from "vue";
import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";

import Compatibility from "./Compatibility.vue";
import FamilyPrompt from "./FamilyPrompt.vue";
import "./style.css";

const sectionComponents = import.meta.glob<{ default: (app: App) => void }>("../../*/docs/components/index.ts", {
  eager: true,
});

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    // Every section shares one set of names, so a name taken twice stops the site instead of hiding a component.
    const register = app.component.bind(app);
    const owners = new Map<string, string>();
    const guarded = (owner: string) =>
      new Proxy(app, {
        get(target, key, receiver) {
          if (key !== "component") return Reflect.get(target, key, receiver);
          return (name: string, component?: Component) => {
            if (component === undefined) return register(name);
            const taken = owners.get(name);
            if (taken) throw new Error(`The component ${name} of ${owner} is already registered by ${taken}`);
            owners.set(name, owner);
            return register(name, component);
          };
        },
      });

    guarded("the site").component("Compatibility", Compatibility);
    guarded("the site").component("FamilyPrompt", FamilyPrompt);
    for (const [path, module] of Object.entries(sectionComponents)) {
      module.default(guarded(path.split("/")[2]));
    }
  },
} satisfies Theme;
