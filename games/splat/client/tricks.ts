import type { Ability } from "../abilities.ts";

/** The sign of every ability: on its button and above the ground. Apart from the rest, so that the buttons load no graphics. */
export const TRICK: Record<Ability, string> = {
  spring: '<path d="M12 0l7 7h-4v3H9V7H5z"/><path d="M6 11h12v2.600L9 15.200h9v2.600L9 19.400h9V22H6v-2.600l9-1.600H6v-2.600l9-1.600H6z"/>',
  swap: '<path d="M8 1v4.500h15v5H8V15L0 8z"/><path d="M16 23v-4.500H1v-4h6l3 2.500v-3.500h6V9l8 7z" opacity=".7"/>',
  hook: '<path d="M10.500 0h3v13h-3z"/><path fill-rule="evenodd" d="M12 24C6 24 2 20 2 13l5 3-2 1c1 3 3.500 4 5.500 4v-9h3v9c2 0 4.500-1 5.500-4l-2-1 5-3c0 7-4 11-10 11z"/>',
  blower: '<path d="M1 8h9l4 3v4l-4 3H1a5 5 0 0 1 0-10z"/><path d="M4 8V4h5v4zM15.500 7.500q3-3 8-2v2.500q-4-1-7 1.500zM16 12h8v2.500h-8zM15.500 18.500q3 3 8 2V18q-4 1-7-1.500z"/>',
  duck: '<path fill-rule="evenodd" d="M7 2a5.500 5.500 0 0 1 5.500 5.500c0 1.600-.6 2.600-1.200 3.500 3 1.400 7 1 11.700-2 0 8-3 13-11 13C5 22 2 19 2 15.500c0-2 .8-3.500 2-4.500A5.500 5.500 0 0 1 7 2zM6.500 5.200a1.400 1.400 0 1 0 1.400 1.400a1.400 1.400 0 0 0-1.400-1.400z"/><path d="M2 6.500v4L-.5 9.500z"/>',
  boulder: '<circle cx="14" cy="12" r="9.500"/><path d="M0 5h5v2.500H0zM0 11h3v2.500H0zM0 17h5v2.500H0z" opacity=".7"/>',
  bubble: '<path fill-rule="evenodd" d="M12 .5a11.500 11.500 0 1 1 0 23a11.500 11.500 0 0 1 0-23zM12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 0 0 0-17z"/><path d="M6 11q.5-5 5.500-5.500v2.500Q9 8.500 8.500 11z"/>',
  mirror: '<path fill-rule="evenodd" d="M12 0c5 0 8 3.700 8 8.500S17 17 12 17 4 13.300 4 8.500 7 0 12 0zM12 3C9 3 7 5.300 7 8.500S9 14 12 14s5-2.300 5-5.500S15 3 12 3z"/><path d="M10.300 17h3.400v7h-3.400zM9 9.500L13 5h2L9 11.700z"/>',
  barrel: '<path d="M5 1h14v3H5zM4 5.500h16V11H4zM4 12.500h16V18H4zM5 19.500h14V23H5z"/>',
  potato: '<path fill-rule="evenodd" d="M3 15c0-5 5-8.500 10-8.500s9 3 9 7.500-4 9-10 9-9-3-9-8zM8 14a1.200 1.200 0 1 0 2.400 0A1.200 1.200 0 0 0 8 14zm6 3.500a1.200 1.200 0 1 0 2.400 0a1.200 1.200 0 0 0-2.400 0z"/><path d="M8 5q-2-2 0-5 2 3 0 5zM13 4.500q-2-2 0-4.500 2 2.500 0 4.500zM18 5.500q-2-2 0-5 2 3 0 5z"/>',
  soap: '<path d="M2 11h16a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3v-6a2 2 0 0 1 2-2z"/><circle cx="8" cy="6" r="3"/><circle cx="15" cy="4" r="4"/><circle cx="21" cy="9" r="2"/>',
  face: '<path d="M12 1l2.500 5L20 3l-1.500 5.500L24 11l-5 2.500 2 6-5.500-2L14 24l-3-5.500L6 22l.5-5.500L0 16l4.500-4L1 7l6 .5L7.500 2z"/>',
};
/** Movement is blue, attack is red, defence is green and pranks are yellow. */
export const TRICK_COLOR: Record<Ability, string> = {
  spring: "#54d6ff", swap: "#54d6ff", hook: "#54d6ff", blower: "#ff8a5c", duck: "#ff8a5c", boulder: "#ff8a5c", bubble: "#7dff8f", mirror: "#7dff8f", barrel: "#7dff8f", potato: "#ffd23f", soap: "#ffd23f", face: "#ffd23f",
};
/** The key on a keyboard. */
export const TRICK_KEY = "Y";
