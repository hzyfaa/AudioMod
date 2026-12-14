/**
 * Build a stereo reverb impulse: random noise that fades to silence.
 * @param context the AudioContext the buffer is for
 * @param duration length of the impulse in seconds
 * @param decay exponent of the fade-out curve (1 - t) ** decay; higher
 *   values make the tail fade sooner
 * @returns the impulse response, for a ConvolverNode
 */
export function createImpulseResponseBuffer(
    context: AudioContext,
    duration: number,
    decay: number,
): AudioBuffer {
    const rate = context.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = context.createBuffer(2, length, rate);

    for (let channel = 0; channel < 2; channel++) {
        const channelData = impulse.getChannelData(channel);
        for (let i = 0; i < length; i++) {
            // Random noise in [-1, 1], faded by the curve over time t in [0, 1).
            const n = Math.random() * 2 - 1;
            const t = i / length;
            channelData[i] = n * Math.pow(1 - t, decay);
        }
    }
    return impulse;
}