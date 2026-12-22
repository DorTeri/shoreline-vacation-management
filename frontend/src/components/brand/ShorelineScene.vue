<script setup lang="ts">
/**
 * The sign-in backdrop: night turns to sunrise over the sea, then the water keeps moving gently.
 * Purely decorative (aria-hidden). With "reduce motion" every animation is off and it shows the sunrise.
 * `tide` makes the sea rise over the whole screen: the transition after a successful sign-in.
 */
defineProps<{ tide?: boolean }>()

// Fixed pseudo-random positions, so the sky looks the same on every visit.
let seed = 7
const random = () => {
  seed = (seed * 9301 + 49297) % 233280
  return seed / 233280
}
const stars = Array.from({ length: 46 }, () => ({
  left: `${(random() * 100).toFixed(1)}%`,
  top: `${(random() * 100).toFixed(1)}%`,
  size: random() < 0.2 ? 3 : 2,
  duration: `${(2 + random() * 3).toFixed(1)}s`,
  delay: `${(random() * 2).toFixed(1)}s`,
}))
const glints = [150, 120, 96, 120, 80, 64, 90, 48]

// Who is "out on the water": a hint of what the app is for. Sample names, not real data.
const boats = [
  { label: 'Alice · 4–6 Jan', approved: true, left: '9%', top: '72%', delay: '-1s', duration: '5s' },
  { label: 'Bob · pending', approved: false, left: '31%', top: '79%', delay: '-2.6s', duration: '6s' },
  { label: 'Carla · 11–12 Jan', approved: true, left: '47%', top: '88%', delay: '-0.4s', duration: '5.5s' },
]
</script>

<template>
  <div class="scene" aria-hidden="true">
    <div class="sky" />
    <div class="night" />
    <div class="stars">
      <span
        v-for="(s, i) in stars"
        :key="i"
        class="star"
        :style="{
          left: s.left,
          top: s.top,
          width: `${s.size}px`,
          height: `${s.size}px`,
          animationDuration: s.duration,
          animationDelay: s.delay,
        }"
      />
    </div>

    <div class="sun-anchor"><div class="sun" /></div>

    <div class="birds">
      <svg class="bird" width="44" height="18" viewBox="0 0 44 18">
        <path d="M2 10 Q 11 0 22 10 Q 33 0 42 10" />
      </svg>
      <svg class="bird bird-2" width="30" height="13" viewBox="0 0 44 18">
        <path d="M2 10 Q 11 0 22 10 Q 33 0 42 10" />
      </svg>
    </div>

    <div class="sea" />
    <div class="glints">
      <span
        v-for="(w, i) in glints"
        :key="i"
        class="glint"
        :style="{ width: `${w}px`, animationDuration: `${2.4 + i * 0.3}s`, animationDelay: `${i * 0.2}s` }"
      />
    </div>

    <svg class="wave wave-back" viewBox="0 0 2880 120" preserveAspectRatio="none">
      <path d="M0 60 Q 180 25 360 60 T 720 60 T 1080 60 T 1440 60 T 1800 60 T 2160 60 T 2520 60 T 2880 60 V120 H0 Z" />
    </svg>
    <svg class="wave wave-mid" viewBox="0 0 2880 160" preserveAspectRatio="none">
      <path d="M0 70 Q 240 20 480 70 T 960 70 T 1440 70 T 1920 70 T 2400 70 T 2880 70 V160 H0 Z" />
    </svg>

    <svg class="wave wave-front" viewBox="0 0 2880 200" preserveAspectRatio="none">
      <path d="M0 90 Q 300 30 600 90 T 1200 90 T 1800 90 T 2400 90 T 3000 90 V200 H0 Z" />
    </svg>

    <!-- After the front wave, so no window height can hide a boat behind it. -->
    <div
      v-for="b in boats"
      :key="b.label"
      class="boat"
      :style="{ left: b.left, top: b.top, animationDelay: b.delay, animationDuration: b.duration }"
    >
      <span :class="b.approved ? 'boat-dot approved' : 'boat-dot pending'" />{{ b.label }}
    </div>

    <svg class="palm" width="340" height="560" viewBox="0 0 340 560">
      <path
        d="M80 560 C 92 440, 120 330, 190 170"
        fill="none"
        stroke="#0b1324"
        stroke-width="20"
        stroke-linecap="round"
      />
      <g fill="#0b1324">
        <path d="M190 170 C 150 120, 90 110, 20 150 C 85 128, 145 140, 188 178 Z" />
        <path d="M190 170 C 160 90, 110 50, 60 40 C 115 70, 155 115, 186 176 Z" />
        <path d="M190 170 C 205 95, 250 55, 310 50 C 255 80, 220 120, 194 178 Z" />
        <path d="M190 170 C 245 140, 300 150, 335 200 C 290 168, 240 165, 192 180 Z" />
        <path d="M190 170 C 225 190, 250 240, 250 300 C 232 245, 210 210, 188 182 Z" />
        <path d="M190 170 C 150 190, 120 235, 115 285 C 140 235, 165 205, 192 182 Z" />
        <circle cx="182" cy="186" r="9" />
        <circle cx="198" cy="190" r="8" />
      </g>
    </svg>

    <div :class="['tide', tide && 'tide-in']" />
  </div>
</template>

<style scoped>
.scene {
  position: fixed;
  inset: 0;
  overflow: hidden;
  --horizon: 64%;
}
.sky {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, #1e1b4b 0%, #4c1d95 30%, #a21caf 46%, #fb7185 58%, #fdba74 var(--horizon));
}
.night {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, #05041f 0%, #0c0a3e 45%, #1e1b4b var(--horizon));
  animation: night 2.6s ease-out 0.2s forwards;
}
.stars {
  position: absolute;
  inset: 0 0 40% 0;
}
.star {
  position: absolute;
  border-radius: 999px;
  background: #fff;
  animation: twinkle ease-in-out infinite;
}
.sun-anchor {
  position: absolute;
  left: 58%;
  top: calc(var(--horizon) - 130px);
  width: 230px;
  height: 230px;
  margin-left: -115px;
}
.sun {
  width: 100%;
  height: 100%;
  border-radius: 999px;
  background: radial-gradient(circle at 50% 45%, #fffbeb 0%, #fde68a 45%, #fb923c 100%);
  animation:
    rise 2.8s cubic-bezier(0.2, 0.7, 0.2, 1) both,
    glow 6s ease-in-out 2.8s infinite;
}
.birds {
  position: absolute;
  top: 17%;
  left: 0;
  width: 100%;
  height: 60px;
}
.bird {
  position: absolute;
  left: -60px;
  top: 0;
  fill: none;
  stroke: #1e1b4b;
  stroke-width: 2.2;
  stroke-linecap: round;
  opacity: 0.55;
  animation: fly 26s linear 1s infinite;
}
.bird-2 {
  left: -110px;
  top: 26px;
  opacity: 0.45;
  animation-duration: 30s;
  animation-delay: 2.2s;
}
.sea {
  position: absolute;
  left: 0;
  right: 0;
  top: var(--horizon);
  bottom: 0;
  background: linear-gradient(180deg, #0f766e 0%, #115e59 45%, #134e4a 100%);
}
.glints {
  position: absolute;
  left: 58%;
  top: calc(var(--horizon) + 12px);
  width: 200px;
  margin-left: -100px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
}
.glint {
  display: block;
  height: 3px;
  border-radius: 999px;
  background: #fde68a;
  animation: shimmer ease-in-out infinite;
}
.wave {
  position: absolute;
  left: 0;
  width: 200%;
  animation: drift linear infinite;
}
.wave-back {
  top: calc(var(--horizon) - 15px);
  height: 60px;
  fill: #14b8a6;
  opacity: 0.55;
  animation-duration: 38s;
}
.wave-mid {
  top: calc(var(--horizon) + 80px);
  height: 90px;
  fill: #0d9488;
  opacity: 0.6;
  animation-duration: 26s;
}
.wave-front {
  bottom: -10px;
  height: 150px;
  fill: #115e59;
  animation-duration: 18s;
}
.boat {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.95);
  color: #09090b;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  box-shadow: 0 8px 24px rgb(12 10 62 / 0.25);
  animation: bob ease-in-out infinite;
}
.boat-dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  box-sizing: border-box;
}
.boat-dot.approved {
  background: #0f766e;
}
.boat-dot.pending {
  border: 2px dashed #d97706;
}
.palm {
  position: absolute;
  left: -30px;
  bottom: -10px;
  transform-origin: 90px 560px;
  animation: sway 7s ease-in-out infinite;
}
.tide {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, #14b8a6 0%, #0f766e 40%, #fafafa 100%);
  background-size: 100% 250%;
  background-position: 0 0;
  transform: translateY(105%);
  border-radius: 50% 50% 0 0 / 60px 60px 0 0;
}
.tide-in {
  animation: tide 0.9s cubic-bezier(0.5, 0, 0.2, 1) forwards;
}

@media (max-width: 1023px) {
  .boat,
  .palm,
  .glints {
    display: none;
  }
  .sun-anchor {
    left: 70%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .scene *,
  .scene *::before {
    animation: none !important;
  }
  .night,
  .birds {
    display: none;
  }
  .tide-in {
    transform: none;
    background-position: 0 100%;
  }
}

@keyframes night {
  to {
    opacity: 0;
  }
}
@keyframes twinkle {
  0%,
  100% {
    opacity: 0.25;
  }
  50% {
    opacity: 1;
  }
}
@keyframes rise {
  from {
    transform: translateY(220px);
  }
  to {
    transform: translateY(0);
  }
}
@keyframes glow {
  0%,
  100% {
    box-shadow: 0 0 90px 40px rgb(253 224 138 / 0.45);
  }
  50% {
    box-shadow: 0 0 140px 70px rgb(253 224 138 / 0.6);
  }
}
@keyframes shimmer {
  0%,
  100% {
    opacity: 0.25;
    transform: scaleX(0.7);
  }
  50% {
    opacity: 0.9;
    transform: scaleX(1);
  }
}
@keyframes drift {
  to {
    transform: translateX(-50%);
  }
}
@keyframes fly {
  to {
    transform: translate(110vw, -120px);
  }
}
@keyframes bob {
  0%,
  100% {
    transform: translateY(0) rotate(-1.5deg);
  }
  50% {
    transform: translateY(-9px) rotate(1.5deg);
  }
}
@keyframes sway {
  0%,
  100% {
    transform: rotate(-2deg);
  }
  50% {
    transform: rotate(2.5deg);
  }
}
@keyframes tide {
  0% {
    transform: translateY(105%);
    background-position: 0 0;
  }
  65% {
    transform: translateY(0);
    border-radius: 0;
    background-position: 0 0;
  }
  100% {
    transform: translateY(0);
    border-radius: 0;
    background-position: 0 100%;
  }
}
</style>
