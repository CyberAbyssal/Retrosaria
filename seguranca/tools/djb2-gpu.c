/* djb2-xor brute forcer (equivalente ao hash() do store.js), compilado -O3.
   Varre 'p'+i até encontrar o alvo; mede hashes/s e projeta o espaço completo. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <time.h>
#include <pthread.h>

#define THREADS 8
#define PREFIX "kikaus::"

typedef struct { long start; long end; const char *target; long found; } work_t;

static uint32_t h32(const char *s) {
    uint32_t h = 5381;
    while (*s) { h = ((h * 33) ^ (unsigned char)*s) & 0xFFFFFFFFu; s++; }
    return h;
}

static void to_b36(uint32_t v, char *out) {
    static const char d[] = "0123456789abcdefghijklmnopqrstuvwxyz";
    char tmp[16]; int n = 0;
    if (v == 0) tmp[n++] = '0';
    while (v) { tmp[n++] = d[v % 36]; v /= 36; }
    int i = 0; out[i++] = 'k';
    while (n) out[i++] = tmp[--n];
    out[i] = 0;
}

static void *worker(void *arg) {
    work_t *w = (work_t *)arg;
    char buf[64], enc[16];
    for (long i = w->start; i < w->end; i++) {
        snprintf(buf, sizeof buf, PREFIX "p%ld", i);
        to_b36(h32(buf), enc);
        if (strcmp(enc, w->target) == 0) { w->found = i; pthread_exit(NULL); }
    }
    pthread_exit(NULL);
}

int main(int argc, char **argv) {
    if (argc < 2) { fprintf(stderr, "uso: %s <hash>\n", argv[0]); return 1; }
    const char *target = argv[1];
    const long LIMIT = 400000000L; /* 4e8: amostra do espaço de 2^32 */
    pthread_t th[THREADS]; work_t work[THREADS];
    struct timespec t0, t1;
    clock_gettime(CLOCK_MONOTONIC, &t0);
    long chunk = LIMIT / THREADS;
    for (int i = 0; i < THREADS; i++) {
        work[i].start = i * chunk; work[i].end = (i + 1) * chunk;
        work[i].target = target; work[i].found = -1;
        pthread_create(&th[i], NULL, worker, &work[i]);
    }
    long found = -1;
    for (int i = 0; i < THREADS; i++) { pthread_join(th[i], NULL); if (work[i].found >= 0) found = work[i].found; }
    clock_gettime(CLOCK_MONOTONIC, &t1);
    double sec = (t1.tv_sec - t0.tv_sec) + (t1.tv_nsec - t0.tv_nsec) / 1e9;
    printf("{\"found\":%ld,\"target\":\"%s\",\"tried\":%ld,\"seconds\":%.2f,\"rate\":%ld,\"full_space_seconds\":%ld}\n",
           found, target, LIMIT, sec, (long)(LIMIT / sec), (long)(4294967296.0 / (LIMIT / sec)));
    return 0;
}
