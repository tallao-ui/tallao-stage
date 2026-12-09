import { mount } from "svelte";
import Site from "./Site.svelte";

const app = document.getElementById("app")!;
app.replaceChildren();
mount(Site, { target: app });
