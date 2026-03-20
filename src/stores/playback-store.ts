import { createSignal } from 'solid-js'

export const [currentTimeUs, setCurrentTimeUs] = createSignal(0)
export const [isPlaying, setIsPlaying] = createSignal(false)
export const [playbackRate, setPlaybackRate] = createSignal(1.0)
export const [loopStart, setLoopStart] = createSignal<number | null>(null)
export const [loopEnd, setLoopEnd] = createSignal<number | null>(null)
