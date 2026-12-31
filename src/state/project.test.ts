import { beforeEach, describe, expect, it } from 'vitest';
import type { Cutout } from '../map/cutout';
import { currentFrame, initialProjectState, useProject } from './project';

const other: Cutout = { center: [13.4, 52.5], w: 0.01, h: 0.005, bearing: 10 };
const store = () => useProject.getState();

describe('frames', () => {
  beforeEach(() => useProject.setState(initialProjectState()));

  it('adds a copy of the current frame and selects it', () => {
    store().setCut(other);
    store().addFrame();
    expect(store().frames).toHaveLength(2);
    expect(store().current).toBe(1);
    expect(currentFrame(store()).cut).toEqual(other);
    expect(store().frames[0]?.id).not.toBe(store().frames[1]?.id);
  });

  it('with "keep map cutout" on, a cutout change applies to all frames', () => {
    store().addFrame();
    store().setCut(other);
    expect(store().frames.map((f) => f.cut)).toEqual([other, other]);
    store().setRatio('1:1');
    expect(store().frames.every((f) => f.ratio === '1:1' && f.cut.h === f.cut.w)).toBe(true);
  });

  it('with it off, frames have their own cutouts', () => {
    store().addFrame();
    store().setKeepCut(false);
    store().setCut(other);
    expect(store().frames[0]?.cut).not.toEqual(other);
    expect(store().frames[1]?.cut).toEqual(other);
  });

  it('switching it on copies the current cutout to all frames', () => {
    store().setKeepCut(false);
    store().addFrame();
    store().setCut(other);
    store().selectFrame(0);
    store().setKeepCut(true);
    expect(store().frames[1]?.cut).toEqual(store().frames[0]?.cut);
    expect(store().frames[1]?.cut).not.toEqual(other);
  });

  it('deletes the current frame but never the last one', () => {
    store().addFrame();
    store().addFrame();
    store().selectFrame(1);
    const keep = [store().frames[0]?.id, store().frames[2]?.id];
    store().deleteFrame();
    expect(store().frames.map((f) => f.id)).toEqual(keep);
    expect(store().current).toBe(0);
    store().deleteFrame();
    store().deleteFrame();
    expect(store().frames).toHaveLength(1);
  });
});
