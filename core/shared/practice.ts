// One person's throwaway game before the match: a small part of it, with a target in reach. It only exists in their own browser.

/** The part of a simulation that practice uses. */
export interface Playable { apply(id: string, command: any, dt: number): void; tick(dt: number): void }

/** What a game gives to make its practice. It is the same every time, so a test can play it too. */
export interface LessonPlan<S extends Playable, F> {
  /** What to do, in a few big words. */
  goal: string;
  /** How, in at most nine words. */
  tip: string;
  /**
   * A new simulation with everything in place: you, easy bots and the first target in reach within three seconds.
   * It has its own numbers and random generator. Call `emit` for its effects.
   * `used` is the one from the last try: put that back in order when you can, because everything on the screen can stay then.
   */
  start(emit: (f: F) => void, used?: S): S;
  /** Begin again at once, because you fell or it is over. */
  over(sim: S): boolean;
  /** Did you do the one thing? `fx` is what just happened. It is only asked until it is true. */
  got(sim: S, fx: readonly F[]): boolean;
}

export class Lesson<S extends Playable, F> {
  readonly goal: string;
  readonly tip: string;
  sim: S;
  /** You did it once. That stays, also when you fall after that. */
  got = false;
  /** How often it began again. */
  tries = 0;
  private readonly me: string;
  private readonly plan: LessonPlan<S, F>;
  private readonly show: (f: F) => void;
  private fx: F[] = [];
  private quiet = false;
  /** `show` gets every effect that somebody can see. */
  constructor(me: string, plan: LessonPlan<S, F>, show: (f: F) => void) {
    this.me = me; this.plan = plan; this.show = show; this.goal = plan.goal; this.tip = plan.tip;
    this.sim = this.begin();
  }
  private begin(used?: S): S {
    // What happens while everything is put in place is not for the eyes.
    this.quiet = true;
    const sim = this.plan.start((f) => { if (!this.quiet) this.fx.push(f); }, used);
    this.quiet = false;
    return sim;
  }
  step(command: object, dt: number): void {
    this.sim.apply(this.me, command, dt);
    this.sim.tick(dt);
    const { fx } = this;
    this.fx = [];
    for (const f of fx) this.show(f);
    this.got ||= this.plan.got(this.sim, fx);
    if (this.plan.over(this.sim)) { this.tries++; this.fx = []; this.sim = this.begin(this.sim); }
  }
}
