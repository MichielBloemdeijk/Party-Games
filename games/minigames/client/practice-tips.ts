import type { MiniId } from "../spec.ts";

export const PRACTICE_TIPS: Record<MiniId, { goal: string; try: string }> = {
  rocket: {
    goal: "Get rid of your rocket before it blows!",
    try: "Run into someone to pass it on.",
  },
  bitterbal: {
    goal: "Eat ripe snacks for more points!",
    try: "Green ring? Press and hold to eat.",
  },
  magnets: {
    goal: "Fling rivals off the edge!",
    try: "Turn red or blue. The same colour pushes them away.",
  },
  sheep: {
    goal: "Get the sheep to shoot your rivals!",
    try: "Shout Boo! behind a sheep with a green ring.",
  },
  airlock: {
    goal: "Be the last one hanging on!",
    try: "Hold to grip a bar until the door shuts.",
  },
  chairs: {
    goal: "Race your chair to the finish!",
    try: "Hold to spray: that drives you. Follow your arrow.",
  },
  chute: {
    goal: "Open late and land on target!",
    try: "Open your chute when your ring turns red.",
  },
  blanket: {
    goal: "Stay warm the longest!",
    try: "Pull as the ring meets your star.",
  },
  cheers: {
    goal: "Have the fullest glass at each toast!",
    try: "Fill up at a barrel. Hold to cover, let go for the toast.",
  },
  tiles: {
    goal: "Friends see your trap. You don’t!",
    try: "A face is missing on a tile? Then it breaks under you.",
  },
  behind: {
    goal: "Bring the most gold to the chest!",
    try: "Walk over a coin to put it in your bag.",
  },
  midnight: {
    goal: "Survive the rockets at each chime!",
    try: "Hold near a rocket to aim it away from you.",
  },
  walkies: {
    goal: "Get dogs to pull rivals into holes!",
    try: "Toss a sausage across the middle hole.",
  },
  shade: {
    goal: "Stay cool longer than everyone else!",
    try: "Plant your feet in a parasol’s shadow.",
  },
  swapshot: {
    goal: "Stay up as the stones crumble!",
    try: "Shoot a rival to trade places.",
  },
  photo: {
    goal: "Follow each photo cue to score!",
    try: "Land on someone’s head inside the frame.",
  },
  lift: {
    goal: "Ride up for points. Too heavy? You drop!",
    try: "Step inside before the bell.",
  },
  tooslow: {
    goal: "Score with high fives or tricks!",
    try: "Hold your hand up and run to another raised hand.",
  },
};
