package com.hydrorov.analisis.robot;

/**
 * Protocolo del robot de inspección Huazhuo P2101 (VEVOR WR030), obtenido del APK del fabricante.
 * Ver claude/protocolo-robot-p2101.md en el proyecto. Sin dependencias de Android: se prueba en el PC.
 */
public final class Protocolo {
    private Protocolo() { }

    public static final byte HEAD = 0x23;
    public static final byte[] CLAVE_PUBLICA = {72, 90, 95, 82, 111, 98, 111, 116};   // "HZ_Robot"

    public static final int CMD_GEAR = 0x01, CMD_CAMARA = 0x02, CMD_LUZ_TRASERA = 0x03, CMD_LUZ_PRINCIPAL = 0x04,
            CMD_LUZ_SECUNDARIA = 0x05, CMD_CREAR_CLAVE = 0x1C, CMD_METRAJE = 0x1D, CMD_TELEMETRIA = 0x1E;

    public static final int GEAR_PARAR = 2;
    /** Subcomandos de tracción: [dirección][velocidad baja, media, alta]. */
    public static int gear(String dir, int vel) {
        int v = Math.max(0, Math.min(2, vel));
        switch (dir) {
            case "adelante": return 3 + v;
            case "atras": return 6 + v;
            case "izquierda": return 9 + v;
            case "derecha": return 12 + v;
            case "atras_izq": return 15 + v;
            case "atras_der": return 18 + v;
            default: return GEAR_PARAR;
        }
    }
    public static int camara(String accion) {
        switch (accion) {
            case "arriba": return 1;
            case "abajo": return 2;
            case "izquierda": return 3;
            case "derecha": return 4;
            case "centrar": return 5;
            default: return 0;   // parar
        }
    }

    /** CRC-16/MODBUS por nibbles (hzUtils.Crc16). */
    private static final int[] T = {0, 52225, 55297, 5120, 61441, 15360, 10240, 58369, 40961, 27648, 30720, 46081, 20480, 39937, 34817, 17408};
    public static int crc16(byte[] d, int n) {
        int c = 0xFFFF;
        for (int i = 0; i < n; i++) {
            int b = d[i] & 0xFF;
            c = (c >> 4) ^ T[(b ^ c) & 15];
            c = (c >> 4) ^ T[((b >> 4) ^ c) & 15];
        }
        return c & 0xFFFF;
    }

    /** RC4 de 16 posiciones por nibbles (hzRc4.cryptRc4). Cifra y descifra en sitio: d[off .. off+len). */
    public static void rc4(byte[] d, int off, int len, byte[] clave) {
        int[] s = new int[16];
        for (int n = 0; n < 16; n++) s[n] = n;
        int i = 0, j = 0;
        for (int n = 0; n < 32; n++) {
            if (i >= clave.length * 2) i = 0;
            int k = (i % 2 == 0) ? (clave[i / 2] & 0xFF) : ((clave[i / 2] & 0xFF) >> 4);
            int a = s[n & 15];
            j = (j + a + k) & 15;
            s[n & 15] = s[j];
            s[j] = a;
            i++;
        }
        int x = 0, y = 0;
        for (int v = 0; v < len * 2; v++) {
            x = (x + 1) & 15;
            int a = s[x];
            y = (y + a) & 15;
            int b = s[y];
            s[x] = b;
            s[y] = a;
            int ks = s[(a + b) & 15];
            int p = off + v / 2;
            d[p] = (byte) ((v & 1) == 1 ? (d[p] ^ (ks << 4)) : (d[p] ^ ks));
        }
    }

    /** Paquete de 19 bytes: 23 | idEquipo(4 LE) | 0C 00 | cmd sub | claveSesion(8) | CRC(2 LE); bytes 7..18 cifrados. */
    public static byte[] paquete(int cmd, int sub, long idEquipo, byte[] claveSesion, byte[] cifrarCon) {
        byte[] p = new byte[19];
        p[0] = HEAD;
        p[1] = (byte) (idEquipo & 255);
        p[2] = (byte) ((idEquipo >> 8) & 255);
        p[3] = (byte) ((idEquipo >> 16) & 255);
        p[4] = (byte) ((idEquipo >> 24) & 255);
        p[5] = 12;
        p[6] = 0;
        p[7] = (byte) cmd;
        p[8] = (byte) sub;
        System.arraycopy(claveSesion, 0, p, 9, 8);
        int c = crc16(p, 17);
        p[17] = (byte) (c & 255);
        p[18] = (byte) ((c >> 8) & 255);
        rc4(p, 7, 12, cifrarCon);
        return p;
    }

    public static byte[] borrarMetraje() {
        byte[] p = {HEAD, 4, 0, 6, 0, 0, 0};
        int c = crc16(p, 5);
        p[5] = (byte) (c & 255);
        p[6] = (byte) ((c >> 8) & 255);
        return p;
    }

    public static float flotante(byte[] b, int o) {
        int bits = (b[o] & 255) | ((b[o + 1] & 255) << 8) | ((b[o + 2] & 255) << 16) | ((b[o + 3] & 255) << 24);
        return Float.intBitsToFloat(bits);
    }
    public static int u16(byte[] b, int o) { return (b[o] & 255) | ((b[o + 1] & 255) << 8); }
}
