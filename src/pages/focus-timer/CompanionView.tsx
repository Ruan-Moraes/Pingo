import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { CompanionMood } from '@/app/store/useFocusStore';
import type { CompanionEquipped } from '@/entities/focus';
import { useTheme } from '@/shared/theme/ThemeContext';
import { mixHex } from '@/shared/theme/tokens';

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The drop's outline in a 100 × 110 box (tip at the top, round belly at y ≈ 98). */
const BODY = 'M50 6 C40 22 16 42 16 64 A34 34 0 0 0 84 64 C84 42 60 22 50 6 Z';

/**
 * What Pingo's face shows. While a focus session runs, the face follows how far it is: it starts relaxed,
 * settles into the flow, gets determined past halfway and lights up in the final stretch.
 */
export type CompanionFace =
  | 'idle'
  | 'paused'
  | 'focusStart'
  | 'focusDeep'
  | 'focusPush'
  | 'focusFinal'
  | 'happy'
  | 'drinking'
  | 'sad'
  | 'sleepy';

/** The face for a mood; `focused` turns into one of the four focus stages by the session's progress (0–1). */
export function companionFace(mood: CompanionMood | CompanionFace, progress = 0): CompanionFace {
  if (mood !== 'focused') return mood;
  if (progress < 0.25) return 'focusStart';
  if (progress < 0.6) return 'focusDeep';
  if (progress < 0.85) return 'focusPush';
  return 'focusFinal';
}

/** How the body moves for each face: bob height, cycles per second, hop (0 = sway, 1 = bounce), squash, tilt. */
type Motion = { amp: number; hz: number; hop: number; squash: number; tilt: number };
const MOTION: Record<CompanionFace, Motion> = {
  idle: { amp: 3, hz: 0.42, hop: 0, squash: 0.025, tilt: 0 },
  paused: { amp: 1.2, hz: 0.25, hop: 0, squash: 0.012, tilt: 0 },
  focusStart: { amp: 2.6, hz: 0.38, hop: 0, squash: 0.022, tilt: 0 },
  focusDeep: { amp: 1.6, hz: 0.28, hop: 0, squash: 0.014, tilt: 0 },
  focusPush: { amp: 2.2, hz: 0.5, hop: 0, squash: 0.03, tilt: 0 },
  focusFinal: { amp: 3.6, hz: 0.75, hop: 0.35, squash: 0.045, tilt: 0 },
  happy: { amp: 8, hz: 1.4, hop: 1, squash: 0.08, tilt: 0 },
  drinking: { amp: 2, hz: 0.45, hop: 0, squash: 0.02, tilt: 2 },
  sad: { amp: 1, hz: 0.22, hop: 0, squash: 0.01, tilt: 0 },
  sleepy: { amp: 1.4, hz: 0.18, hop: 0, squash: 0.015, tilt: 4 },
};
/** Time to blend from one face's motion into the next, so a change never jerks the body. */
const BLEND = { duration: 600, easing: Easing.inOut(Easing.cubic) };

/**
 * "Pingo", the focus companion: an original water-drop character drawn in SVG. Its face follows the mood
 * (and, while focusing, the session's progress) and it wears the items equipped from the collection.
 *
 * The body moves on one continuous phase that runs on the UI thread. A new mood only blends the motion's
 * parameters, so the drop never restarts or reverses mid-bob. It also blinks now and then, and faces
 * cross-fade. Still with reduced motion, or with `animated={false}` (collection thumbnails).
 */
export function CompanionView({
  mood,
  progress = 0,
  equipped,
  size = 120,
  showScene = true,
  animated = true,
}: {
  mood: CompanionMood | CompanionFace;
  /** Progress of the running focus session (0–1); picks the focus stage face. */
  progress?: number;
  equipped: CompanionEquipped;
  size?: number;
  showScene?: boolean;
  animated?: boolean;
}) {
  const { tokens, scheme } = useTheme();
  const c = tokens.c;
  const reduce = useReducedMotion();
  const live = animated && !reduce;
  const face = companionFace(mood, progress);
  const m = MOTION[face];

  const phase = useSharedValue(0);
  const amp = useSharedValue(m.amp);
  const hz = useSharedValue(m.hz);
  const hop = useSharedValue(m.hop);
  const squash = useSharedValue(m.squash);
  const tilt = useSharedValue(m.tilt);
  const blink = useSharedValue(1);

  useEffect(() => {
    amp.value = withTiming(m.amp, BLEND);
    hz.value = withTiming(m.hz, BLEND);
    hop.value = withTiming(m.hop, BLEND);
    squash.value = withTiming(m.squash, BLEND);
    tilt.value = withTiming(m.tilt, BLEND);
  }, [m, amp, hz, hop, squash, tilt]);

  const frame = useFrameCallback((f) => {
    // Clamp the step so a dropped frame (or a return from the background) doesn't skip the phase ahead.
    const dt = Math.min(f.timeSincePreviousFrame ?? 16, 50) / 1000;
    phase.value = (phase.value + dt * hz.value) % 1;
  }, false);

  useEffect(() => {
    frame.setActive(live);
    if (!live) phase.set(0);
  }, [live, frame, phase]);

  // Blinks every few seconds, sometimes twice in a row.
  useEffect(() => {
    if (!live) {
      blink.value = 1;
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const close = () => withTiming(0.08, { duration: 70, easing: Easing.in(Easing.quad) });
    const open = () => withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) });
    const schedule = () => {
      timer = setTimeout(() => {
        blink.value = Math.random() < 0.2 ? withSequence(close(), open(), close(), open()) : withSequence(close(), open());
        schedule();
      }, 2200 + Math.random() * 3200);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [live, blink]);

  /** 0 on the ground, 1 at the top of the bob or hop. */
  const lift = useDerivedValue(() => {
    const smooth = 0.5 - 0.5 * Math.cos(2 * Math.PI * phase.value);
    const bounce = Math.abs(Math.sin(Math.PI * phase.value));
    return (1 - hop.value) * smooth + hop.value * bounce;
  });

  const h = size * 1.1;
  const bodyStyle = useAnimatedStyle(() => {
    // Squash concentrates where the drop touches down, stretch where it leaves the ground.
    const ground = Math.pow(1 - lift.value, 3);
    const sy = 1 - squash.value * ground + squash.value * 0.4 * lift.value;
    const sx = 1 + squash.value * 0.8 * ground - squash.value * 0.25 * lift.value;
    const unit = size / 100;
    return {
      transform: [
        // Keep the bottom of the drop in place while it squashes.
        { translateY: -amp.value * unit * lift.value + (h * (1 - sy)) / 2 },
        { rotate: `${tilt.value * Math.sin(2 * Math.PI * phase.value)}deg` },
        { scaleX: sx },
        { scaleY: sy },
      ],
    };
  });
  const shadowProps = useAnimatedProps(() => ({
    rx: 24 * (1 - 0.28 * lift.value),
    opacity: 0.13 * (1 - 0.45 * lift.value),
  }));

  const body = c.water;
  const light = mixHex(body, '#FFFFFF', 0.45);
  const ink = scheme === 'dark' ? '#0B1A22' : '#0A2530';

  return (
    <View style={{ width: size, height: h }} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg style={StyleSheet.absoluteFill} width={size} height={h} viewBox="0 0 100 110">
        {showScene && equipped.scene ? <Scene id={equipped.scene} /> : null}
        <AnimatedEllipse cx={50} cy={104} ry={3.5} fill={ink} animatedProps={shadowProps} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, bodyStyle]}>
        <Svg style={StyleSheet.absoluteFill} width={size} height={h} viewBox="0 0 100 110">
          <Defs>
            <LinearGradient id="pingoBody" x1="0.2" y1="0" x2="0.8" y2="1">
              <Stop offset="0" stopColor={light} />
              <Stop offset="1" stopColor={body} />
            </LinearGradient>
          </Defs>
          <Path d={BODY} fill="url(#pingoBody)" />
          <Ellipse cx={34} cy={50} rx={6} ry={10} fill="#FFFFFF" opacity={0.35} transform="rotate(25 34 50)" />
          <Circle cx={30} cy={66} r={2} fill="#FFFFFF" opacity={0.3} />
          {equipped.neck ? <Neck id={equipped.neck} /> : null}
        </Svg>
        <Animated.View
          key={face}
          style={StyleSheet.absoluteFill}
          entering={live ? FadeIn.duration(220) : undefined}
          exiting={live ? FadeOut.duration(160) : undefined}
        >
          <Svg width={size} height={h} viewBox="0 0 100 110">
            <Face face={face} ink={ink} blink={blink} />
          </Svg>
        </Animated.View>
        {equipped.face || equipped.hat ? (
          <Svg style={StyleSheet.absoluteFill} width={size} height={h} viewBox="0 0 100 110">
            {equipped.face ? <FaceItem id={equipped.face} ink={ink} /> : null}
            {equipped.hat ? <Hat id={equipped.hat} /> : null}
          </Svg>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** An open eye that blinks: its height follows `blink`, and its shine hides while it is closed. */
function Eye({
  cx,
  cy,
  rx,
  ry,
  ink,
  blink,
  shine = 1,
}: {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  ink: string;
  blink: SharedValue<number>;
  /** 0 = no shine, 1 = one highlight, 2 = sparkly (two highlights). */
  shine?: 0 | 1 | 2;
}) {
  const eyeProps = useAnimatedProps(() => ({ ry: ry * blink.value }));
  const shineProps = useAnimatedProps(() => ({ opacity: blink.value > 0.6 ? 1 : 0 }));
  return (
    <G>
      <AnimatedEllipse cx={cx} cy={cy} rx={rx} fill={ink} animatedProps={eyeProps} />
      {shine >= 1 ? <AnimatedCircle cx={cx + rx * 0.32} cy={cy - ry * 0.32} r={rx * 0.34} fill="#FFFFFF" animatedProps={shineProps} /> : null}
      {shine === 2 ? <AnimatedCircle cx={cx - rx * 0.35} cy={cy + ry * 0.38} r={rx * 0.18} fill="#FFFFFF" animatedProps={shineProps} /> : null}
    </G>
  );
}

/** A four-point sparkle. */
function Sparkle({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  const k = r * 0.28;
  return (
    <Path
      d={`M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r} Z`}
      fill={color}
    />
  );
}

function Cheeks({ opacity }: { opacity: number }) {
  return (
    <G opacity={opacity}>
      <Ellipse cx={32.5} cy={74} rx={5} ry={3} fill="#FF7AA2" />
      <Ellipse cx={67.5} cy={74} rx={5} ry={3} fill="#FF7AA2" />
    </G>
  );
}

const line = (ink: string, width = 2.6) => ({ stroke: ink, strokeWidth: width, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

function Face({ face, ink, blink }: { face: CompanionFace; ink: string; blink: SharedValue<number> }) {
  switch (face) {
    case 'focusStart':
      // Fresh start: relaxed brows, bright eyes, a small smile.
      return (
        <G>
          <Path d="M35 57.5 Q40 55.5 45 57.5" {...line(ink, 2)} />
          <Path d="M55 57.5 Q60 55.5 65 57.5" {...line(ink, 2)} />
          <Eye cx={40} cy={65} rx={3.5} ry={4.1} ink={ink} blink={blink} />
          <Eye cx={60} cy={65} rx={3.5} ry={4.1} ink={ink} blink={blink} />
          <Path d="M45 74.5 Q50 78.5 55 74.5" {...line(ink)} />
          <Cheeks opacity={0.25} />
        </G>
      );
    case 'focusDeep':
      // In the flow: calm, half-lidded eyes and a straight, content mouth.
      return (
        <G>
          <Path d="M35 58.5 L45 58.5" {...line(ink, 2)} />
          <Path d="M55 58.5 L65 58.5" {...line(ink, 2)} />
          <Eye cx={40} cy={66} rx={3.6} ry={2.5} ink={ink} blink={blink} shine={0} />
          <Eye cx={60} cy={66} rx={3.6} ry={2.5} ink={ink} blink={blink} shine={0} />
          <Path d="M35.6 63.6 L44.4 63.6" {...line(ink, 2.2)} />
          <Path d="M55.6 63.6 L64.4 63.6" {...line(ink, 2.2)} />
          <Path d="M46 76 Q50 77.8 54 76" {...line(ink, 2.4)} />
        </G>
      );
    case 'focusPush':
      // Past halfway: determined brows, a firm smile and a drop of effort.
      return (
        <G>
          <Path d="M34 57 L45 60" {...line(ink, 2.4)} />
          <Path d="M66 57 L55 60" {...line(ink, 2.4)} />
          <Eye cx={40} cy={65.5} rx={3.4} ry={3.6} ink={ink} blink={blink} />
          <Eye cx={60} cy={65.5} rx={3.4} ry={3.6} ink={ink} blink={blink} />
          <Path d="M44 75.5 Q50 79 56 75.5" {...line(ink)} />
          <Path d="M72 45 Q75.5 51 72 54 Q68.5 51 72 45 Z" fill="#E0F2FE" stroke={ink} strokeOpacity={0.25} strokeWidth={0.8} />
        </G>
      );
    case 'focusFinal':
      // Final stretch: sparkly eyes, a big open smile and sparkles around.
      return (
        <G>
          <Path d="M35 55.5 Q40 52.5 45 55.5" {...line(ink, 2)} />
          <Path d="M55 55.5 Q60 52.5 65 55.5" {...line(ink, 2)} />
          <Eye cx={40} cy={65} rx={4.2} ry={4.9} ink={ink} blink={blink} shine={2} />
          <Eye cx={60} cy={65} rx={4.2} ry={4.9} ink={ink} blink={blink} shine={2} />
          <Path d="M42.5 73 Q50 82.5 57.5 73 Z" fill={ink} />
          <Path d="M46.5 77.6 Q50 80.6 53.5 77.6 Q50 76.2 46.5 77.6 Z" fill="#FF8FAB" />
          <Cheeks opacity={0.45} />
          <Sparkle x={77} y={40} r={4.5} color="#FACC15" />
          <Sparkle x={22} y={48} r={3} color="#FDE68A" />
        </G>
      );
    case 'happy':
      return (
        <G>
          <Path d="M34.5 66 Q40 58.5 45.5 66" {...line(ink, 3)} />
          <Path d="M54.5 66 Q60 58.5 65.5 66" {...line(ink, 3)} />
          <Path d="M41.5 72.5 Q50 85 58.5 72.5 Z" fill={ink} />
          <Path d="M46 78.4 Q50 82 54 78.4 Q50 76.8 46 78.4 Z" fill="#FF8FAB" />
          <Cheeks opacity={0.5} />
          <Sparkle x={78} y={38} r={5} color="#FACC15" />
          <Sparkle x={21} y={44} r={3.5} color="#FDE68A" />
          <Sparkle x={84} y={56} r={2.5} color="#FDE68A" />
        </G>
      );
    case 'drinking':
      // Sipping from a little glass through a straw, eyes closed in delight.
      return (
        <G>
          <Path d="M35 64 Q40 68 45 64" {...line(ink, 2.6)} />
          <Path d="M55 64 Q60 68 65 64" {...line(ink, 2.6)} />
          <Cheeks opacity={0.4} />
          <Circle cx={50} cy={76} r={2.6} fill={ink} />
          <Path d="M51.5 75.5 L61 69.5 L72 69.5 L72 84" stroke="#F472B6" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M65 73 L79 73 L77.4 92 L66.6 92 Z" fill="#FFFFFF" fillOpacity={0.75} stroke={ink} strokeOpacity={0.3} strokeWidth={1} />
          <Path d="M65.6 80 L78.4 80 L77.4 92 L66.6 92 Z" fill="#7DD3FC" />
        </G>
      );
    case 'sad':
      return (
        <G>
          <Path d="M34 59 L45 57" {...line(ink, 2.2)} />
          <Path d="M66 59 L55 57" {...line(ink, 2.2)} />
          <Eye cx={40} cy={66} rx={3.4} ry={3.6} ink={ink} blink={blink} />
          <Eye cx={60} cy={66} rx={3.4} ry={3.6} ink={ink} blink={blink} />
          <Path d="M44 79 Q50 73 56 79" {...line(ink)} />
          <Path d="M64.5 70 Q67 75 64.5 77.5 Q62 75 64.5 70 Z" fill="#7DD3FC" />
        </G>
      );
    case 'sleepy':
      return (
        <G>
          <Path d="M35 66 Q40 68.5 45 66" {...line(ink, 2.6)} />
          <Path d="M55 66 Q60 68.5 65 66" {...line(ink, 2.6)} />
          <Ellipse cx={50} cy={76} rx={3} ry={2.2} fill={ink} />
          <SvgText x={70} y={44} fontSize={12} fontWeight="700" fill={ink} opacity={0.6}>z</SvgText>
          <SvgText x={78} y={34} fontSize={9} fontWeight="700" fill={ink} opacity={0.45}>z</SvgText>
        </G>
      );
    case 'paused':
      // Waiting: eyes open, a patient flat mouth.
      return (
        <G>
          <Eye cx={40} cy={65} rx={3.5} ry={3.9} ink={ink} blink={blink} />
          <Eye cx={60} cy={65} rx={3.5} ry={3.9} ink={ink} blink={blink} />
          <Path d="M46 76 L54 76" {...line(ink)} />
        </G>
      );
    default:
      return (
        <G>
          <Eye cx={40} cy={65} rx={3.8} ry={4.4} ink={ink} blink={blink} />
          <Eye cx={60} cy={65} rx={3.8} ry={4.4} ink={ink} blink={blink} />
          <Path d="M44 74 Q50 79.5 56 74" {...line(ink)} />
          <Cheeks opacity={0.22} />
        </G>
      );
  }
}

function Hat({ id }: { id: string }) {
  switch (id) {
    case 'hat_cap':
      return (
        <G>
          <Path d="M33 31 Q50 8 67 31 Z" fill="#EF4444" />
          <Rect x={28} y={29} width={46} height={5} rx={2.5} fill="#B91C1C" />
          <Circle cx={50} cy={14} r={2} fill="#B91C1C" />
        </G>
      );
    case 'hat_beanie':
      return (
        <G>
          <Path d="M33 33 Q50 6 67 33 Z" fill="#8B5CF6" />
          <Rect x={31} y={29} width={38} height={7} rx={3.5} fill="#6D28D9" />
          <Circle cx={50} cy={10} r={4.5} fill="#F5F3FF" />
        </G>
      );
    case 'hat_party':
      return (
        <G>
          <Path d="M39 32 L50 2 L61 32 Z" fill="#F59E0B" />
          <Path d="M42 24 L58 24 M45 16 L55 16" stroke="#FFFFFF" strokeWidth={2} />
          <Circle cx={50} cy={3} r={3.5} fill="#EC4899" />
        </G>
      );
    case 'hat_flower':
      return (
        <G>
          {[0, 72, 144, 216, 288].map((a) => (
            <Ellipse key={a} cx={62} cy={22} rx={3.2} ry={6} fill="#F472B6" transform={`rotate(${a} 62 28)`} />
          ))}
          <Circle cx={62} cy={28} r={3.4} fill="#FDE047" />
        </G>
      );
    case 'hat_headphones':
      return (
        <G>
          <Path d="M22 60 Q22 22 50 22 Q78 22 78 60" stroke="#334155" strokeWidth={4.5} fill="none" strokeLinecap="round" />
          <Rect x={13} y={52} width={11} height={18} rx={5} fill="#0F172A" />
          <Rect x={76} y={52} width={11} height={18} rx={5} fill="#0F172A" />
        </G>
      );
    case 'hat_crown':
      return (
        <G>
          <Path d="M34 33 L36 15 L43 24 L50 11 L57 24 L64 15 L66 33 Z" fill="#FACC15" stroke="#CA8A04" strokeWidth={1.4} />
          <Circle cx={50} cy={27} r={2.4} fill="#EF4444" />
        </G>
      );
    default:
      return null;
  }
}

function FaceItem({ id, ink }: { id: string; ink: string }) {
  switch (id) {
    case 'face_glasses':
      return (
        <G stroke={ink} strokeWidth={2} fill="none">
          <Circle cx={40} cy={65} r={7} />
          <Circle cx={60} cy={65} r={7} />
          <Path d="M47 65 L53 65" />
        </G>
      );
    case 'face_sunglasses':
      return (
        <G>
          <Rect x={31} y={59} width={17} height={11} rx={4} fill="#111827" />
          <Rect x={52} y={59} width={17} height={11} rx={4} fill="#111827" />
          <Path d="M48 63 L52 63" stroke="#111827" strokeWidth={2} />
          <Path d="M34 62 L38 62" stroke="#FFFFFF" strokeWidth={1.4} opacity={0.6} />
        </G>
      );
    case 'face_blush':
      return (
        <G opacity={0.6}>
          <Ellipse cx={32} cy={74} rx={6} ry={3.5} fill="#FB7185" />
          <Ellipse cx={68} cy={74} rx={6} ry={3.5} fill="#FB7185" />
        </G>
      );
    case 'face_monocle':
      return (
        <G>
          <Circle cx={60} cy={65} r={7.5} stroke="#CA8A04" strokeWidth={2.2} fill="#FFFFFF" fillOpacity={0.15} />
          <Path d="M66 70 Q72 82 66 92" stroke="#CA8A04" strokeWidth={1.2} fill="none" />
        </G>
      );
    default:
      return null;
  }
}

function Neck({ id }: { id: string }) {
  switch (id) {
    case 'neck_bowtie':
      return (
        <G>
          <Path d="M50 92 L38 85 L38 99 Z" fill="#EF4444" />
          <Path d="M50 92 L62 85 L62 99 Z" fill="#EF4444" />
          <Circle cx={50} cy={92} r={3} fill="#B91C1C" />
        </G>
      );
    case 'neck_scarf':
      return (
        <G>
          <Path d="M24 84 Q50 96 76 84 L78 90 Q50 103 22 90 Z" fill="#10B981" />
          <Path d="M62 92 L66 106 L72 104 L68 90 Z" fill="#059669" />
        </G>
      );
    case 'neck_medal':
      return (
        <G>
          <Path d="M40 80 L50 94 L60 80" stroke="#3B82F6" strokeWidth={4} fill="none" />
          <Circle cx={50} cy={97} r={6.5} fill="#FACC15" stroke="#CA8A04" strokeWidth={1.4} />
          <SvgText x={50} y={100} fontSize={7} fontWeight="800" fill="#92400E" textAnchor="middle">1</SvgText>
        </G>
      );
    default:
      return null;
  }
}

function Scene({ id }: { id: string }) {
  switch (id) {
    case 'scene_bubbles':
      return (
        <G opacity={0.5}>
          {[
            [12, 30, 4], [88, 22, 5], [8, 78, 3], [92, 70, 4], [20, 12, 2.5], [80, 48, 2.5],
          ].map(([x, y, r], i) => (
            <Circle key={i} cx={x} cy={y} r={r} stroke="#38BDF8" strokeWidth={1.4} fill="#E0F2FE" fillOpacity={0.4} />
          ))}
        </G>
      );
    case 'scene_sunset':
      return (
        <G>
          <Defs>
            <LinearGradient id="sunset" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FDBA74" />
              <Stop offset="1" stopColor="#F472B6" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={100} height={110} rx={18} fill="url(#sunset)" opacity={0.55} />
          <Circle cx={80} cy={22} r={9} fill="#FDE68A" />
        </G>
      );
    case 'scene_night':
      return (
        <G>
          <Rect x={0} y={0} width={100} height={110} rx={18} fill="#1E1B4B" opacity={0.85} />
          <Path d="M82 14 A9 9 0 1 0 90 26 A7 7 0 1 1 82 14 Z" fill="#FDE68A" />
          {[[12, 18], [24, 34], [10, 60], [90, 52], [70, 8], [86, 86]].map(([x, yy], i) => (
            <Circle key={i} cx={x} cy={yy} r={1.2} fill="#FFFFFF" />
          ))}
        </G>
      );
    case 'scene_ocean':
      return (
        <G>
          <Defs>
            <LinearGradient id="ocean" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#67E8F9" />
              <Stop offset="1" stopColor="#1D4ED8" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={100} height={110} rx={18} fill="url(#ocean)" opacity={0.6} />
          <Path d="M10 110 Q4 92 12 80 Q18 70 10 58" stroke="#16A34A" strokeWidth={3} fill="none" />
          <Path d="M90 110 Q96 96 88 86" stroke="#16A34A" strokeWidth={3} fill="none" />
        </G>
      );
    case 'scene_rainbow':
      return (
        <G opacity={0.55}>
          {['#EF4444', '#F59E0B', '#FACC15', '#22C55E', '#3B82F6', '#8B5CF6'].map((col, i) => (
            <Path key={col} d={`M${4 + i * 4} 70 A${46 - i * 4} ${46 - i * 4} 0 0 1 ${96 - i * 4} 70`} stroke={col} strokeWidth={4} fill="none" />
          ))}
        </G>
      );
    default:
      return null;
  }
}
