import type { Component } from "svelte";
import type { Props } from "../../core/scene.ts";
import Arrow from "./Arrow.svelte";
import Box from "./Box.svelte";
import Code from "./Code.svelte";
import Image from "./Image.svelte";
import Icon from "./Icon.svelte";
import Packet from "./Packet.svelte";
import Path from "./Path.svelte";
import Table from "./Table.svelte";
import Three from "./Three.svelte";
import Terminal from "./Terminal.svelte";
import Text from "./Text.svelte";
import { ACTOR_TYPES, type ActorType } from "./names.ts";

/**
 * What an actor receives: its props at this moment, the stage size, and the URL relative paths in
 * the scene resolve against. Any Svelte component with these props can be an actor, including your
 * own UI: pass it in `actors` to Stage or Player and use its name as `type` in the scene.
 */
export type ActorProps = { p: Props; size: { w: number; h: number }; base?: string };
export type ActorComponent = Component<ActorProps>;

/**
 * Built-in actors that draw. `camera` and `group` draw nothing themselves: the stage reads the
 * camera to frame the view, and a group to place the actors inside it.
 */
export const ACTORS: Record<Exclude<ActorType, "camera" | "group">, ActorComponent> = {
  box: Box,
  text: Text,
  arrow: Arrow,
  packet: Packet,
  code: Code,
  terminal: Terminal,
  image: Image,
  path: Path,
  table: Table,
  icon: Icon,
  three: Three,
};

/** Every type a scene may use: the built-in ones plus your own. */
export function actorTypes(custom?: Record<string, ActorComponent>): string[] {
  return [...ACTOR_TYPES, ...Object.keys(custom ?? {})];
}

export { ACTOR_TYPES, type ActorType } from "./names.ts";
