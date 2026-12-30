/*
 * The flyer as a manikin: a jointed body of capsules with a ball for the helmet, drawn into every film at once the way
 * its measured camera sees it, and moved until it covers what the films show.
 *
 * model.py says for each film how likely every pixel is every part of him rather than the empty chamber; here a whole
 * body is drawn into three films and scored in about 60 us, so hundreds of thousands of bodies can be tried. Metres in
 * the tunnel's own axes (src/scene/dimensions.js), lengths of the avatar (src/scene/segments.js) times `SIZE`.
 */
#include <math.h>
#include <stdlib.h>
#include <string.h>

#define PX 112 /* a cut of a film is PX x PX pixels (cuts.py) */
#define NP (PX * PX)

/* The order model.py knows them in. GAZE and FRONT are places ahead of the face and of the chest: they say how the two are turned. */
enum { HIPS, HIP_L, HIP_R, MID, NECK, SHOULDER_L, SHOULDER_R, ELBOW_L, ELBOW_R, WRIST_L, WRIST_R, HAND_L, HAND_R, KNEE_L, KNEE_R,
  ANKLE_L, ANKLE_R, TOE_L, TOE_R, HEEL_L, HEEL_R, HEAD, GAZE, FRONT, JOINTS };
enum { EMPTY, TRUNK, UPPER_ARM, FOREARM, HAND, THIGH, SHIN, FOOT, HELMET, PARTS };

typedef struct { float focal, cx, cy, bend[4], fold, at[3], turn[9]; int fisheye; } Camera; /* turn: the camera's axes in its columns, it looks along -Z */
typedef struct { int seen; float zoom, u, v, late, weight; const signed char *looks; const signed char *wide; } View; /* one film's cut: its middle (u, v) in the film, how much later than the main film it was taken (s), looks[(part - 1) * NP + pixel] in 1/30 nat */
typedef struct { float at[3], turn[7][4], bend[6]; } State; /* turns: hips, chest, neck, shoulders, hips' joints (quaternions xyzw, each in the frame it hangs on); bends: elbows, knees, ankles */
typedef struct { float J[JOINTS][3], chest[4], head[4]; } Body;
typedef struct {
  float place[JOINTS][3], hold[JOINTS]; /* where the neighbouring moments say each joint is, and how strongly */
  float point[13][4], points;           /* the detector's points, their sureness, and what they weigh together */
  float speed[3], picture;              /* how fast he flies; what the pictures weigh */
  float chest[3], chest_hold, face[3], face_hold; /* the way the chest and the face are known to be turned */
} Wish;

static float SIZE = 1, RADIUS = 2.1336f;
static const float HELMET_R = 0.14f, HEAD_UP = 0.235f;
static const float HIP = 0.11f, WAIST = 0.24f, CHEST = 0.31f, SHOULDER = 0.2f, SHOULDER_UP = 0.266f;
/* The arms reach a fifth farther than the avatar's: a raised shoulder and the fingers. Measured on the films of 23.12. */
static const float ARM[3] = {0.344f, 0.31f, 0.18f}, LEG[3] = {0.463f, 0.429f, 0.19f};
static const float RAISE = 0.08f; /* an arm straight up lifts its shoulder this much */

void setup(float size, float radius) { SIZE = size; RADIUS = radius; }
/* The doorway: a gap in the glass towards (x, z), a unit vector, `half` metres to either side of it. Without one the chamber is closed. */
static float DOOR_X = 1, DOOR_Z = 0, DOOR_HALF = 0;
void doorway(float x, float z, float half) { DOOR_X = x; DOOR_Z = z; DOOR_HALF = half; }

/* ---- turning ---- */
static inline void mul(const float *a, const float *b, float *o) {
  float x = a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], y = a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0];
  float z = a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], w = a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2];
  o[0] = x; o[1] = y; o[2] = z; o[3] = w;
}
static inline void rotate(const float *q, float x, float y, float z, float *o) {
  float tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
  o[0] = x + q[3] * tx + q[1] * tz - q[2] * ty; o[1] = y + q[3] * ty + q[2] * tx - q[0] * tz; o[2] = z + q[3] * tz + q[0] * ty - q[1] * tx;
}
static inline void by_vector(float x, float y, float z, float *q) {
  float a = sqrtf(x * x + y * y + z * z), s = a > 1e-6f ? sinf(a / 2) / a : 0.5f;
  q[0] = x * s; q[1] = y * s; q[2] = z * s; q[3] = cosf(a / 2);
}
static inline void unit4(float *q) { float n = 1 / sqrtf(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]); for (int i = 0; i < 4; i++) q[i] *= n; }
static inline void hang(const float *from, const float *q, float x, float y, float z, float *o) { float v[3]; rotate(q, x, y, z, v); for (int i = 0; i < 3; i++) o[i] = from[i] + v[i]; }
static inline float square(float x) { return x * x; }
static inline float apart(const float *a, const float *b) { return sqrtf(square(a[0] - b[0]) + square(a[1] - b[1]) + square(a[2] - b[2])); }

/* ---- the body ---- */
static void pose(const State *s, Body *b) {
  const float S = SIZE, *hips = s->turn[0];
  float(*J)[3] = b->J;
  memcpy(J[HIPS], s->at, 12);
  hang(s->at, hips, HIP * S, 0, 0, J[HIP_L]);
  hang(s->at, hips, -HIP * S, 0, 0, J[HIP_R]);
  hang(s->at, hips, 0, WAIST * S, 0, J[MID]);
  mul(hips, s->turn[1], b->chest);
  hang(J[MID], b->chest, 0, CHEST * S, 0, J[NECK]);
  hang(J[MID], b->chest, 0, SHOULDER_UP * S, 0.2f, J[FRONT]);
  mul(b->chest, s->turn[2], b->head);
  hang(J[NECK], b->head, 0, HEAD_UP * S, 0.02f, J[HEAD]);
  hang(J[HEAD], b->head, 0, 0, 0.17f, J[GAZE]);
  for (int k = 0; k < 2; k++) {
    float q[4], arm[3], side = k ? -SHOULDER : SHOULDER;
    rotate(s->turn[3 + k], 0, -1, 0, arm);
    hang(J[MID], b->chest, side * S, (SHOULDER_UP + RAISE * (arm[1] > 0 ? arm[1] : 0)) * S, 0, J[SHOULDER_L + k]);
    mul(b->chest, s->turn[3 + k], q);
    hang(J[SHOULDER_L + k], q, 0, -ARM[0] * S, 0, J[ELBOW_L + k]);
    float c = cosf(s->bend[k]), n = sinf(s->bend[k]);
    hang(J[ELBOW_L + k], q, 0, -ARM[1] * S * c, ARM[1] * S * n, J[WRIST_L + k]);
    hang(J[WRIST_L + k], q, 0, -ARM[2] * S * c, ARM[2] * S * n, J[HAND_L + k]);
    mul(hips, s->turn[5 + k], q);
    hang(J[HIP_L + k], q, 0, -LEG[0] * S, 0, J[KNEE_L + k]);
    c = cosf(s->bend[2 + k]); n = sinf(s->bend[2 + k]);
    hang(J[KNEE_L + k], q, 0, -LEG[1] * S * c, -LEG[1] * S * n, J[ANKLE_L + k]);
    /* the foot turns in the shin's own frame: heel under the ankle, toes ahead or pointed */
    float knee[4] = {sinf(s->bend[2 + k] / 2), 0, 0, cosf(s->bend[2 + k] / 2)}, shin[4];
    mul(q, knee, shin);
    float ca = cosf(s->bend[4 + k]), sa = sinf(s->bend[4 + k]);
    hang(J[ANKLE_L + k], shin, 0, (-0.06f * ca + 0.05f * sa) * S, (-0.06f * sa - 0.05f * ca) * S, J[HEEL_L + k]);
    hang(J[ANKLE_L + k], shin, 0, (-0.06f * ca - LEG[2] * sa) * S, (-0.06f * sa + LEG[2] * ca) * S, J[TOE_L + k]);
  }
}
void joints(const State *s, float *o) { Body b; pose(s, &b); memcpy(o, b.J, sizeof b.J); }
void frames(const State *s, float *o) { Body b; pose(s, &b); memcpy(o, b.chest, 16); memcpy(o + 4, b.head, 16); }

/* ---- drawing ---- */
/* A place in the tunnel -> its pixel in the cut and how many pixels a metre is there; 0 where the lens does not reach. */
static inline int project(const Camera *C, const View *V, const float *P, const float *shift, float *x, float *y, float *metre) {
  float a = P[0] + shift[0] - C->at[0], b = P[1] + shift[1] - C->at[1], c = P[2] + shift[2] - C->at[2];
  float vx = a * C->turn[0] + b * C->turn[3] + c * C->turn[6], vy = a * C->turn[1] + b * C->turn[4] + c * C->turn[7], vz = a * C->turn[2] + b * C->turn[5] + c * C->turn[8];
  float aside = sqrtf(vx * vx + vy * vy) + 1e-9f, far = sqrtf(aside * aside + vz * vz);
  if (vz >= -0.05f || far < 0.12f) return 0;
  float off = atan2f(aside, -vz), u = C->fisheye ? off : aside / -vz;
  if (u >= C->fold) return 0;
  float w = u * u, d = u * (1 + w * (C->bend[0] + w * (C->bend[1] + w * (C->bend[2] + w * C->bend[3]))));
  float grows = 1 + w * (3 * C->bend[0] + w * (5 * C->bend[1] + w * (7 * C->bend[2] + w * 9 * C->bend[3])));
  if (!C->fisheye) grows *= 1 + w;
  float k = C->focal * d / aside;
  *x = (C->cx + k * vx - V->u) * V->zoom + PX / 2;
  *y = (C->cy - k * vy - V->v) * V->zoom + PX / 2;
  *metre = 0.5f * V->zoom * C->focal * (d / (aside / far) + fmaxf(grows, 0.2f)) / far;
  return 1;
}

typedef struct { int a, b, part; float ra, rb, far, x0, y0, r0, x1, y1, r1; } Piece;
enum { SIDE_L = JOINTS, SIDE_R, PLACES }; /* the two flanks of the chest: it is wider than its spine */
static const Piece PIECES[] = {
  {HIP_L, SIDE_L, TRUNK, 0.095f, 0.095f}, {HIP_R, SIDE_R, TRUNK, 0.095f, 0.095f}, {HIPS, NECK, TRUNK, 0.1f, 0.085f}, {NECK, HEAD, TRUNK, 0.055f, 0.055f},
  {SHOULDER_L, ELBOW_L, UPPER_ARM, 0.055f, 0.047f}, {SHOULDER_R, ELBOW_R, UPPER_ARM, 0.055f, 0.047f},
  {ELBOW_L, WRIST_L, FOREARM, 0.047f, 0.037f}, {ELBOW_R, WRIST_R, FOREARM, 0.047f, 0.037f}, {WRIST_L, HAND_L, HAND, 0.042f, 0.036f}, {WRIST_R, HAND_R, HAND, 0.042f, 0.036f},
  {HIP_L, KNEE_L, THIGH, 0.085f, 0.062f}, {HIP_R, KNEE_R, THIGH, 0.085f, 0.062f}, {KNEE_L, ANKLE_L, SHIN, 0.06f, 0.045f}, {KNEE_R, ANKLE_R, SHIN, 0.06f, 0.045f},
  {HEEL_L, TOE_L, FOOT, 0.045f, 0.04f}, {HEEL_R, TOE_R, FOOT, 0.045f, 0.04f},
};
enum { PIECE_COUNT = sizeof PIECES / sizeof *PIECES };

#define BOX(p) \
  float most = fmaxf((p)->r0, (p)->r1); \
  int xa = (int)floorf(fminf((p)->x0, (p)->x1) - most), xb = (int)ceilf(fmaxf((p)->x0, (p)->x1) + most); \
  int ya = (int)floorf(fminf((p)->y0, (p)->y1) - most), yb = (int)ceilf(fmaxf((p)->y0, (p)->y1) + most); \
  xa = xa < 0 ? 0 : xa; ya = ya < 0 ? 0 : ya; xb = xb > PX - 1 ? PX - 1 : xb; yb = yb > PX - 1 ? PX - 1 : yb; \
  float dx = (p)->x1 - (p)->x0, dy = (p)->y1 - (p)->y0, per = 1 / (dx * dx + dy * dy + 1e-6f), dr = (p)->r1 - (p)->r0;
#define INSIDE(p, x, y) ({ float wx = (x) - (p)->x0, wy = (y) - (p)->y0, t = (wx * dx + wy * dy) * per; t = t < 0 ? 0 : t > 1 ? 1 : t; \
  float ex = wx - t * dx, ey = wy - t * dy, r = (p)->r0 + t * dr; ex * ex + ey * ey <= r * r; })

static void capsule(unsigned char *map, const Piece *p) {
  BOX(p)
  for (int y = ya; y <= yb; y++) for (int x = xa; x <= xb; x++) if (INSIDE(p, x, y)) map[y * PX + x] = (unsigned char)p->part;
}
/* The helmet: a ball, which a wide lens draws as an ellipse. */
static void ball(unsigned char *map, const Camera *C, const View *V, const float *H, const float *shift, float x0, float y0, float metre) {
  float f[3], a[3] = {C->turn[0], C->turn[3], C->turn[6]}, away = 0, along = 0;
  for (int i = 0; i < 3; i++) f[i] = H[i] + shift[i] - C->at[i], away += f[i] * f[i];
  for (int i = 0; i < 3; i++) f[i] /= sqrtf(away), along += a[i] * f[i];
  float n = 0;
  for (int i = 0; i < 3; i++) a[i] -= along * f[i], n += a[i] * a[i];
  for (int i = 0; i < 3; i++) a[i] /= sqrtf(n + 1e-9f);
  float b[3] = {f[1] * a[2] - f[2] * a[1], f[2] * a[0] - f[0] * a[2], f[0] * a[1] - f[1] * a[0]}, A[3], B[3], xa, ya, xb, yb, m;
  for (int i = 0; i < 3; i++) A[i] = H[i] + 0.05f * a[i], B[i] = H[i] + 0.05f * b[i];
  if (!project(C, V, A, shift, &xa, &ya, &m) || !project(C, V, B, shift, &xb, &yb, &m)) return;
  float s = 0.05f / HELMET_R, j00 = (xa - x0) / s, j10 = (ya - y0) / s, j01 = (xb - x0) / s, j11 = (yb - y0) / s, det = j00 * j11 - j01 * j10, r = 1.15f * HELMET_R * metre;
  if (fabsf(det) < 1e-6f) return;
  for (int y = (int)fmaxf(0, floorf(y0 - r)); y <= y0 + r && y < PX; y++) for (int x = (int)fmaxf(0, floorf(x0 - r)); x <= x0 + r && x < PX; x++) {
    float ex = x - x0, ey = y - y0, o = (j11 * ex - j01 * ey) / det, p = (j00 * ey - j10 * ex) / det;
    if (o * o + p * p < 1) map[y * PX + x] = HELMET;
  }
}

/* The pieces of a body as one film shows them, the farthest first; returns how many. `limbs` 0: neither arms nor legs, 1: no arms, 2: all. */
typedef struct { Piece p[PIECE_COUNT + 1]; float x, y, metre, shift[3]; } Drawn;
static int lay(const Camera *C, const View *V, const Body *b, const float *speed, int limbs, Drawn *D) {
  float X[PLACES], Y[PLACES], M[PLACES], far[PLACES], side[2][3];
  char ok[PLACES];
  for (int i = 0; i < 3; i++) D->shift[i] = speed[i] * V->late;
  hang(b->J[MID], b->chest, 0.115f * SIZE, 0.24f * SIZE, 0, side[0]);
  hang(b->J[MID], b->chest, -0.115f * SIZE, 0.24f * SIZE, 0, side[1]);
  for (int j = 0; j < PLACES; j++) {
    const float *P = j < JOINTS ? b->J[j] : side[j - JOINTS];
    ok[j] = (char)project(C, V, P, D->shift, X + j, Y + j, M + j);
    far[j] = apart(P, C->at);
  }
  int n = 0;
  for (int k = 0; k < PIECE_COUNT; k++) {
    Piece q = PIECES[k];
    if ((limbs < 2 && q.part >= UPPER_ARM && q.part <= HAND) || (limbs < 1 && q.part >= THIGH) || !ok[q.a] || !ok[q.b]) continue;
    q.x0 = X[q.a]; q.y0 = Y[q.a]; q.r0 = q.ra * SIZE * M[q.a];
    q.x1 = X[q.b]; q.y1 = Y[q.b]; q.r1 = q.rb * SIZE * M[q.b];
    q.far = 0.5f * (far[q.a] + far[q.b]);
    D->p[n++] = q;
  }
  D->x = X[HEAD]; D->y = Y[HEAD]; D->metre = M[HEAD];
  if (ok[HEAD]) { Piece q = {HEAD, HEAD, HELMET}; q.far = far[HEAD] - 0.03f; D->p[n++] = q; }
  for (int i = 1; i < n; i++) { Piece q = D->p[i]; int j = i - 1; while (j >= 0 && D->p[j].far < q.far) { D->p[j + 1] = D->p[j]; j--; } D->p[j + 1] = q; }
  return n;
}
static void paint(unsigned char *map, const Camera *C, const View *V, const Body *b, const Drawn *D, const Piece *p) {
  if (p->part == HELMET) ball(map, C, V, b->J[HEAD], D->shift, D->x, D->y, D->metre); else capsule(map, p);
}
/* Which part of him every pixel of a cut shows (0: none). */
void draw(const Camera *C, const View *V, const State *s, const float *speed, unsigned char *map) {
  Body b; Drawn D;
  pose(s, &b);
  memset(map, 0, NP);
  for (int i = 0, n = lay(C, V, &b, speed, 2, &D); i < n; i++) paint(map, C, V, &b, &D, D.p + i);
}

/* ---- what a body costs ---- */
/* How much better the body explains a film than the empty chamber does (nats). The helmet is seen best, so it says the most. */
static float explains(const Camera *C, const View *V, const Body *b, const float *speed) {
  unsigned char map[NP]; Drawn D;
  memset(map, 0, NP);
  int n = lay(C, V, b, speed, 2, &D), all = 0, helmet = 0;
  for (int i = 0; i < n; i++) paint(map, C, V, b, &D, D.p + i);
  const signed char *L = V->looks - NP;
  for (int i = 0; i < NP; i++) { int part = map[i]; if (part) { int v = L[part * NP + i]; all += v; if (part == HELMET) helmet += v; } }
  return V->weight * (all + 1.5f * helmet) / 30.f;
}
static inline float beyond(float x, float lo, float hi, float s) { float d = x < lo ? lo - x : x > hi ? x - hi : 0; return d * d / (2 * s * s); }
/* What a body would rather not do: joints past their range, and far from how people mostly fly. */
static float comfort(const State *s) {
  const float *q = s->turn[1];
  float e = 2 * (square(q[0] / 0.30f) + square(q[1] / 0.26f) + square(q[2] / 0.2f));
  q = s->turn[2];
  float way = q[3] < 0 ? -1 : 1;
  e += 2 * (square((q[0] * way - 0.04f) / 0.45f) + square(q[1] / 0.5f) + square(q[2] / 0.25f));
  for (int k = 0; k < 2; k++) {
    float side = k ? -1 : 1, t[3];
    e += beyond(s->bend[k], 0.05f, 2.5f, 0.12f) + 0.5f * square(s->bend[k] - 0.7f);
    e += beyond(s->bend[2 + k], 0, 2.5f, 0.1f) + 0.5f * square((s->bend[2 + k] - 0.5f) / 0.8f);
    e += beyond(s->bend[4 + k], -0.3f, 1.1f, 0.12f) + 0.5f * square((s->bend[4 + k] - 0.5f) / 0.6f);
    q = s->turn[3 + k];
    rotate(q, 0, -1, 0, t);
    e += beyond(t[2], -0.7f, 2, 0.12f) + beyond(t[0] * side, -0.45f, 2, 0.15f) + 0.25f * square(2 * atan2f(q[1], q[3]) / 1.4f);
    q = s->turn[5 + k];
    rotate(q, 0, -1, 0, t);
    float ahead = atan2f(t[2], -t[1]), turned = 2 * atan2f(q[1], q[3]);
    e += beyond(ahead, -0.6f, 1.9f, 0.15f) + 0.5f * square((ahead - 0.25f) / 0.7f) + beyond(t[0] * side, -0.25f, 0.85f, 0.12f) + 0.5f * square((t[0] * side - 0.12f) / 0.35f);
    if (turned > (float)M_PI) turned -= 2 * (float)M_PI;
    if (turned < -(float)M_PI) turned += 2 * (float)M_PI;
    e += beyond(turned, -0.8f, 0.8f, 0.15f) + 0.5f * square(turned / 0.6f);
  }
  return e;
}
/* The detector's points: the order of `Wish.point`, and the same body with its sides taken the other way round. */
static const int POINT_OF[13] = {HEAD, SHOULDER_L, SHOULDER_R, ELBOW_L, ELBOW_R, WRIST_L, WRIST_R, HIP_L, HIP_R, KNEE_L, KNEE_R, ANKLE_L, ANKLE_R};
static const int TWIN[13] = {0, 2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 12, 11};
static float off_points(const Wish *w, const Body *b) {
  if (w->points <= 0) return 0;
  float e[2] = {0, 0};
  for (int k = 0; k < 13; k++) for (int s = 0; s < 2; s++) {
    const float *K = w->point[s ? TWIN[k] : k];
    if (K[3] > 0) e[s] += K[3] * 3 * (1 - expf(-square(apart(b->J[POINT_OF[k]], K) / 0.12f) / 2));
  }
  return w->points * fminf(e[0], e[1] + 0.3f);
}
/* What it costs a joint to be behind the glass; in the doorway there is none. */
static inline float outside(const float *J) {
  float e = beyond(sqrtf(J[0] * J[0] + J[2] * J[2]), 0, RADIUS, 0.05f);
  if (e == 0 || DOOR_HALF <= 0 || J[0] * DOOR_X + J[2] * DOOR_Z <= 0) return e;
  return fminf(e, beyond(fabsf(J[0] * DOOR_Z - J[2] * DOOR_X), 0, DOOR_HALF, 0.05f));
}

static float cost(const Camera *C, const View *V, int films, const Wish *w, const State *s) {
  Body b;
  pose(s, &b);
  float e = comfort(s) + off_points(w, &b), seen = 0, v[3];
  for (int c = 0; c < films; c++) if (V[c].seen) seen += explains(C + c, V + c, &b, w->speed);
  e -= w->picture * seen;
  for (int j = 0; j < JOINTS; j++) if (w->hold[j] > 0) { float d = w->hold[j] * square(apart(b.J[j], w->place[j])); e += d < 9 ? d : 6 * sqrtf(d) - 9; }
  static const int INSIDE_GLASS[] = {HIPS, NECK, HEAD, KNEE_L, KNEE_R, ANKLE_L, ANKLE_R, WRIST_L, WRIST_R};
  for (int i = 0; i < 9; i++) { const float *J = b.J[INSIDE_GLASS[i]]; e += outside(J) + beyond(J[1], -0.02f, 9, 0.05f); }
  if (w->chest_hold > 0) { rotate(b.chest, 0, 0, 1, v); e += w->chest_hold * (1 - v[0] * w->chest[0] - v[1] * w->chest[1] - v[2] * w->chest[2]); }
  if (w->face_hold > 0) { rotate(b.head, 0, 0, 1, v); e += w->face_hold * (1 - v[0] * w->face[0] - v[1] * w->face[1] - v[2] * w->face[2]); }
  return e;
}
float energy(const Camera *C, const View *V, int films, const Wish *w, const State *s) { return cost(C, V, films, w, s); }

/* ---- moving the body ---- */
static inline unsigned next(unsigned *r) { *r ^= *r << 13; *r ^= *r >> 17; *r ^= *r << 5; return *r; }
static inline float chance(unsigned *r) { return (next(r) & 0xffffff) / 16777216.f; }
static inline float bell(unsigned *r) { float u = chance(r) + 1e-7f, v = chance(r); return sqrtf(-2 * logf(u)) * cosf(2 * (float)M_PI * v); }
static void turn_by(float *q, float x, float y, float z) { float d[4]; by_vector(x, y, z, d); mul(q, d, q); unit4(q); }
/* The kinds of small move; model.py picks some of them by their bit (LEGS, ARMS). */
enum { SHIFT, TURN, SPIN, SWING, BEND_CHEST, NOD, ARM_L, ARM_R, FLEX_ARM_L, FLEX_ARM_R, LEG_L, LEG_R, FLEX_LEG_L, FLEX_LEG_R, THROW_ARM_L, THROW_ARM_R, THROW_LEG_L,
  THROW_LEG_R, POINT_L, POINT_R, TWIST_HIPS, TWIST_CHEST, SPIN_TRUNK, BOTH_ARMS, MOVES };
static const float STEP[MOVES] = {.03f, .10f, .15f, .10f, .08f, .15f, .2f, .2f, .2f, .2f, .12f, .12f, .15f, .15f, .2f, .2f, .2f, .2f, .15f, .15f, .15f, .15f, .12f, .2f};
static void move(State *s, int kind, float step, unsigned *r) {
  float x = bell(r) * step, y = bell(r) * step, z = bell(r) * step, a[3], c[3], d[4], t[4];
  int k = kind & 1; /* SHIFT is 0, so the left one of every pair of moves is even */
  switch (kind) {
    case SHIFT: s->at[0] += x; s->at[1] += y; s->at[2] += z; break;
    case TURN: turn_by(s->turn[0], x, y, z); break;
    case SPIN: turn_by(s->turn[0], 0, 1.4f * y, 0); break;
    case SWING: /* about the middle of the trunk */
      rotate(s->turn[0], 0, 0.3f * SIZE, 0, a); turn_by(s->turn[0], x, y, z); rotate(s->turn[0], 0, 0.3f * SIZE, 0, c);
      for (int i = 0; i < 3; i++) s->at[i] += a[i] - c[i];
      break;
    case BEND_CHEST: turn_by(s->turn[1], x, y, z); break;
    case NOD: turn_by(s->turn[2], x, 1.3f * y, 0.6f * z); break;
    case ARM_L: case ARM_R: turn_by(s->turn[3 + k], x, y, z); break;
    case FLEX_ARM_L: case FLEX_ARM_R: s->bend[k] += 1.4f * x; break;
    case LEG_L: case LEG_R: turn_by(s->turn[5 + k], x, y, z); break;
    case FLEX_LEG_L: case FLEX_LEG_R: s->bend[2 + k] += 1.4f * x; break;
    case THROW_ARM_L: case THROW_ARM_R: turn_by(s->turn[3 + k], x, y, z); s->bend[k] += bell(r) * step; break;
    case THROW_LEG_L: case THROW_LEG_R: turn_by(s->turn[5 + k], x, y, z); s->bend[2 + k] += bell(r) * step; s->bend[4 + k] += bell(r) * step; break;
    case POINT_L: case POINT_R: s->bend[4 + k] += 1.4f * x; break;
    case TWIST_HIPS: /* the hips turn, the chest stays */
      by_vector(x, y, z, d); mul(s->turn[0], d, s->turn[0]); unit4(s->turn[0]);
      d[0] = -d[0]; d[1] = -d[1]; d[2] = -d[2]; mul(d, s->turn[1], t); memcpy(s->turn[1], t, 16); unit4(s->turn[1]); break;
    case TWIST_CHEST: /* the chest turns, the head stays */
      by_vector(0.5f * x, 1.3f * y, 0.5f * z, d); mul(s->turn[1], d, s->turn[1]); unit4(s->turn[1]);
      d[0] = -d[0]; d[1] = -d[1]; d[2] = -d[2]; mul(d, s->turn[2], t); memcpy(s->turn[2], t, 16); unit4(s->turn[2]); break;
    case SPIN_TRUNK: /* the trunk turns about its length, head and limbs stay */
      by_vector(0, 1.5f * y, 0, d); mul(s->turn[0], d, s->turn[0]); unit4(s->turn[0]);
      d[1] = -d[1]; for (int i = 2; i < 7; i++) { mul(d, s->turn[i], t); memcpy(s->turn[i], t, 16); unit4(s->turn[i]); } break;
    case BOTH_ARMS: turn_by(s->turn[3], x, y, z); turn_by(s->turn[4], x, -y, -z); break;
  }
}
/* Tries small moves of the `kinds` (bits) and keeps what costs less; a kind that keeps winning takes longer steps. Returns the cost. */
float improve(const Camera *C, const View *V, int films, const Wish *w, State *s, int tries, float scale, unsigned seed, unsigned kinds) {
  unsigned r = seed * 2654435761u + 12345u;
  if (!r) r = 1;
  float step[MOVES], e = cost(C, V, films, w, s);
  for (int i = 0; i < MOVES; i++) step[i] = STEP[i] * scale;
  for (int i = 0; i < tries; i++) {
    int k = (int)(next(&r) % MOVES);
    while (!(kinds >> k & 1)) k = (int)(next(&r) % MOVES);
    State t = *s;
    move(&t, k, step[k], &r);
    float n = cost(C, V, films, w, &t);
    if (n < e) { e = n; *s = t; step[k] *= 1.35f; } else step[k] *= 0.93f;
    step[k] = fminf(fmaxf(step[k], STEP[k] * 0.04f), STEP[k] * 2.5f);
  }
  return e;
}

/* ---- every way to hold an arm or a leg ---- */
/* The rest of the body in a film: which part each pixel shows, how far that is, and how many pixels off the body the others are (up to 6). */
typedef struct { unsigned char map[NP], off[NP]; float far[NP]; } Rest;
/* What lies along the body's outline may be the body itself, drawn a little too thin or beside its place: it says less (percent) for a limb. */
static const int OUTLINE[7] = {0, 0, 0, 0, 35, 70, 100};
static const float ENDS_SAY = 1.7f; /* a glove or a shoe is the surest thing about a limb */
static void rest_of(const Camera *C, const View *V, const Body *b, const float *speed, int limbs, Rest *R) {
  unsigned char one[NP]; Drawn D;
  memset(R->map, 0, NP);
  for (int i = 0; i < NP; i++) R->far[i] = 1e9f;
  for (int i = 0, n = lay(C, V, b, speed, limbs, &D); i < n; i++) {
    memset(one, 0, NP);
    paint(one, C, V, b, &D, D.p + i);
    for (int k = 0; k < NP; k++) if (one[k]) { R->map[k] = one[k]; R->far[k] = D.p[i].far; }
  }
  for (int k = 0; k < NP; k++) R->off[k] = R->map[k] ? 0 : 6;
  for (int r = 1; r < 6; r++) for (int y = 1; y < PX - 1; y++) for (int x = 1; x < PX - 1; x++) {
    int k = y * PX + x, near = 0;
    if (R->off[k] != 6) continue;
    for (int j = -1; j <= 1 && !near; j++) for (int i = -1; i <= 1; i++) if (R->off[k + j * PX + i] == r - 1) near = 1;
    if (near) R->off[k] = (unsigned char)r;
  }
}
typedef struct { int n, at[1800]; short gain[1800]; } Stamp; /* the pixels a limb takes and what each gives; the film's number in the upper bits */
static unsigned taken[NP], turn_no = 0;
static int stroke(int film, const View *V, const Rest *R, const Piece *p, int end, Stamp *S) {
  const signed char *L = V->looks - NP, *W = V->wide - NP;
  int sum = 0;
  BOX(p)
  for (int y = ya; y <= yb; y++) for (int x = xa; x <= xb; x++) {
    int k = y * PX + x;
    if (taken[k] == turn_no || R->far[k] < p->far || !INSIDE(p, x, y)) continue;
    taken[k] = turn_no;
    int under = R->map[k], g = under ? L[p->part * NP + k] - L[under * NP + k] : W[p->part * NP + k];
    if (!under && g > 0) { g = g * OUTLINE[R->off[k]] / 100; if (end) g = (int)(g * ENDS_SAY); }
    sum += g;
    if (S && S->n < 1800) { S->at[S->n] = film << 16 | k; S->gain[S->n++] = (short)g; }
  }
  return sum;
}
typedef struct { const float *len, *thick; int part; } Limb;
static const float ARM_THICK[4] = {.055f, .047f, .037f, .034f}, LEG_THICK[4] = {.08f, .062f, .045f, .04f};
static const Limb LIMBS[2] = {{ARM, ARM_THICK, UPPER_ARM}, {LEG, LEG_THICK, THIGH}};
/* `way`: the directions (unit vectors in the tunnel) of the limb's three pieces, from `from`. What it would explain in all films (nats). */
static float limb(const Camera *C, const View *V, int films, const Rest *R, const Limb *l, const float *from, const float *way, const float *speed, Stamp *S) {
  float P[4][3], all = 0;
  memcpy(P[0], from, 12);
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) P[j + 1][i] = P[j][i] + l->len[j] * SIZE * way[3 * j + i];
  if (S) S->n = 0;
  for (int c = 0; c < films; c++) {
    if (!V[c].seen) continue;
    float shift[3] = {speed[0] * V[c].late, speed[1] * V[c].late, speed[2] * V[c].late}, x[4], y[4], m[4], far[4];
    int ok = 1, sum = 0, order[3] = {0, 1, 2};
    for (int j = 0; j < 4; j++) { ok &= project(C + c, V + c, P[j], shift, x + j, y + j, m + j); far[j] = apart(P[j], C[c].at); }
    if (!ok) continue;
    Piece p[3];
    for (int k = 0; k < 3; k++) p[k] = (Piece){0, 0, l->part + k, 0, 0, 0.5f * (far[k] + far[k + 1]), x[k], y[k], l->thick[k] * SIZE * m[k], x[k + 1], y[k + 1], l->thick[k + 1] * SIZE * m[k + 1]};
    /* the nearest first: a pixel belongs to the first piece that takes it */
    for (int i = 1; i < 3; i++) for (int j = i; j > 0 && p[order[j]].far < p[order[j - 1]].far; j--) { int t = order[j]; order[j] = order[j - 1]; order[j - 1] = t; }
    turn_no++;
    for (int k = 0; k < 3; k++) sum += stroke(c, V + c, R + c, p + order[k], order[k] == 2, S);
    all += V[c].weight * sum / 30.f;
  }
  return all;
}
/* Where the limb starts when it points along `u`: a raised arm lifts its shoulder. */
static void start_of(const Body *b, int legs, int side, const float *u, float *o) {
  if (legs) { memcpy(o, b->J[HIP_L + side], 12); return; }
  float up[3];
  rotate(b->chest, 0, 1, 0, up);
  float high = up[0] * u[0] + up[1] * u[1] + up[2] * u[2];
  hang(b->J[MID], b->chest, (side ? -SHOULDER : SHOULDER) * SIZE, (SHOULDER_UP + RAISE * (high > 0 ? high : 0)) * SIZE, 0, o);
}
/* `gain[n]` for n ways (9 floats each) to hold one arm or leg. */
void ways(const Camera *C, const View *V, int films, const State *s, int legs, int side, const float *speed, const float *way, int n, float *gain) {
  static Rest R[4];
  Body b; float from[3];
  pose(s, &b);
  for (int c = 0; c < films; c++) if (V[c].seen) rest_of(C + c, V + c, &b, speed, legs ? 0 : 1, R + c);
  for (int i = 0; i < n; i++) { start_of(&b, legs, side, way + 9 * i, from); gain[i] = limb(C, V, films, R, LIMBS + legs, from, way + 9 * i, speed, 0); }
}
/* The same for both sides at once, and `twice[left * rights + right]`: what the two would claim both. */
void pairs(const Camera *C, const View *V, int films, const State *s, int legs, const float *speed, const float *left, int lefts, const float *right, int rights, float *gl, float *gr, float *twice) {
  static Rest R[4];
  Body b; float from[3];
  Stamp *S = malloc(sizeof(Stamp));
  size_t all = (size_t)films * NP;
  short *G = calloc((size_t)rights * all, sizeof(short));
  pose(s, &b);
  for (int c = 0; c < films; c++) if (V[c].seen) rest_of(C + c, V + c, &b, speed, legs ? 0 : 1, R + c);
  for (int j = 0; j < rights; j++) {
    start_of(&b, legs, 1, right + 9 * j, from);
    gr[j] = limb(C, V, films, R, LIMBS + legs, from, right + 9 * j, speed, S);
    for (int k = 0; k < S->n; k++) G[(size_t)j * all + (size_t)(S->at[k] >> 16) * NP + (S->at[k] & 0xffff)] = S->gain[k] ? S->gain[k] : 1;
  }
  for (int i = 0; i < lefts; i++) {
    start_of(&b, legs, 0, left + 9 * i, from);
    gl[i] = limb(C, V, films, R, LIMBS + legs, from, left + 9 * i, speed, S);
    for (int j = 0; j < rights; j++) {
      const short *g = G + (size_t)j * all;
      long sum = 0;
      for (int k = 0; k < S->n; k++) { short other = g[(size_t)(S->at[k] >> 16) * NP + (S->at[k] & 0xffff)]; if (other) sum += S->gain[k] > other ? other : S->gain[k]; }
      twice[i * rights + j] = sum / 30.f;
    }
  }
  free(S); free(G);
}

/* ---- which way the helmet is turned (facing.py) ---- */
#define HX 64 /* a cut of the head is HX x HX pixels */
#define TX 24 /* the helmet's looks lie on a TX x TX map folded round the ball */
static inline int spot(float x, float y, float z) {
  float n = 1 / (fabsf(x) + fabsf(y) + fabsf(z) + 1e-9f), u = x * n, v = y * n;
  if (z < 0) { float a = (1 - fabsf(v)) * (u >= 0 ? 1 : -1), b = (1 - fabsf(u)) * (v >= 0 ? 1 : -1); u = a; v = b; }
  int i = (int)((u * 0.5f + 0.5f) * TX), j = (int)((v * 0.5f + 0.5f) * TX);
  return (j < 0 ? 0 : j > TX - 1 ? TX - 1 : j) * TX + (i < 0 ? 0 : i > TX - 1 ? TX - 1 : i);
}
/* code: a colour's number per pixel (255: nothing seen); odds[TX * TX * colours]; axes: right, down and away of the cut in the tunnel; turns: 9 floats
 * (rows: the head's left, up and ahead); shifts: pixels the cut may be off. out[n * shifts]: how well each turn repeats what is seen. */
void helmet_fits(const unsigned char *code, const float *odds, int colours, const float *axes, const float *turns, int n, const int *shifts, int shift_count, float radius, float *out) {
  static int px[4096], tx[4096];
  static float nx[4096], ny[4096], nz[4096], weight[4096];
  int m = 0;
  for (int y = -31; y < 32; y += 2) for (int x = -31; x < 32; x += 2) {
    float o = x / radius, p = y / radius, s = 0.95f - o * o - p * p;
    if (s <= 0) continue;
    s = sqrtf(s + 0.05f);
    px[m] = (y + HX / 2) * HX + x + HX / 2;
    nx[m] = o * axes[0] + p * axes[3] - s * axes[6]; ny[m] = o * axes[1] + p * axes[4] - s * axes[7]; nz[m] = o * axes[2] + p * axes[5] - s * axes[8];
    weight[m++] = 0.35f + 0.65f * s;
  }
  for (int i = 0; i < n; i++) {
    const float *r = turns + 9 * i;
    for (int k = 0; k < m; k++) tx[k] = colours * spot(nx[k] * r[0] + ny[k] * r[1] + nz[k] * r[2], nx[k] * r[3] + ny[k] * r[4] + nz[k] * r[5], nx[k] * r[6] + ny[k] * r[7] + nz[k] * r[8]);
    for (int j = 0; j < shift_count; j++) {
      int by = shifts[2 * j + 1] * HX + shifts[2 * j];
      float s = 0;
      for (int k = 0; k < m; k++) { int q = px[k] + by; if (q < 0 || q >= HX * HX || code[q] == 255) continue; s += weight[k] * odds[tx[k] + code[q]]; }
      out[i * shift_count + j] = s;
    }
  }
}
/* Adds what one cut shows, the head turned `turn`, to the counts of colours on the map; left and right are taken for alike. */
void helmet_learns(const unsigned char *code, const float *axes, const float *turn, int ox, int oy, float radius, int colours, float *counts) {
  for (int y = 0; y < HX; y++) for (int x = 0; x < HX; x++) {
    int c = code[y * HX + x];
    float o = (x - HX / 2 - ox) / radius, p = (y - HX / 2 - oy) / radius, s = 1 - o * o - p * p;
    if (c == 255 || s <= 0.06f) continue;
    s = sqrtf(s);
    float a = o * axes[0] + p * axes[3] - s * axes[6], b = o * axes[1] + p * axes[4] - s * axes[7], d = o * axes[2] + p * axes[5] - s * axes[8];
    float hx = a * turn[0] + b * turn[1] + d * turn[2], hy = a * turn[3] + b * turn[4] + d * turn[5], hz = a * turn[6] + b * turn[7] + d * turn[8];
    counts[spot(hx, hy, hz) * colours + c] += s;
    counts[spot(-hx, hy, hz) * colours + c] += s;
  }
}
