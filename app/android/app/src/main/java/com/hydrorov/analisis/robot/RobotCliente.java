package com.hydrorov.analisis.robot;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.security.SecureRandom;
import java.util.Calendar;
import javax.net.SocketFactory;

/**
 * Cliente del robot P2101: sesión cifrada con el robot (control y sensores) y lectura del contador de cable del carrete.
 * Repite cada segundo la orden de movimiento activa (como la app del fabricante) y se reconecta sola si se cae.
 * Sin dependencias de Android: el SocketFactory permite amarrar los sockets a la red Wi-Fi del robot.
 */
public class RobotCliente {

    public interface Oyente { void alCambiar(Estado e); }

    public static class Estado {
        public volatile boolean conectado, sesion, carrete;
        public volatile Float giro, inclinacion, presion, metraje;
        public volatile String error = "";
    }

    private final String ip, ipCarrete;
    private final int puerto, puertoCarrete;
    private final SocketFactory fabrica;
    private final Oyente oyente;
    public final Estado estado = new Estado();

    private volatile boolean vivo = true;
    private volatile Socket sock, sockCarrete;
    private volatile OutputStream salida, salidaCarrete;
    private volatile byte[] claveSesion;
    private volatile long idEquipo;
    private volatile int[] ordenContinua;   // {cmd, sub} que se repite cada segundo
    private final Object lockEnvio = new Object();

    public RobotCliente(String ip, int puerto, String ipCarrete, int puertoCarrete, SocketFactory fabrica, Oyente oyente) {
        this.ip = ip; this.puerto = puerto; this.ipCarrete = ipCarrete; this.puertoCarrete = puertoCarrete;
        this.fabrica = fabrica != null ? fabrica : SocketFactory.getDefault();
        this.oyente = oyente;
    }

    public void iniciar() {
        hilo("robot-control", this::bucleControl);
        hilo("robot-latido", this::bucleLatido);
        hilo("robot-carrete", this::bucleCarrete);
    }

    public void detener() {
        vivo = false;
        if (ordenContinua != null) parar();
        cerrar(sock); cerrar(sockCarrete);
    }

    // ------------------------------------------------------------ órdenes
    public void mover(String dir, int vel) {
        int sub = Protocolo.gear(dir, vel);
        if (sub == Protocolo.GEAR_PARAR) { parar(); return; }
        ordenContinua = new int[]{Protocolo.CMD_GEAR, sub};
        enviar(Protocolo.CMD_GEAR, sub);
    }
    public void parar() { ordenContinua = null; enviar(Protocolo.CMD_GEAR, Protocolo.GEAR_PARAR); }
    public void camara(String accion) {
        int sub = Protocolo.camara(accion);
        ordenContinua = sub == 0 ? null : new int[]{Protocolo.CMD_CAMARA, sub};
        enviar(Protocolo.CMD_CAMARA, sub);
    }
    public void luz(String canal, int valor) {
        int v = Math.max(0, Math.min(100, valor));
        if ("trasera".equals(canal)) enviar(Protocolo.CMD_LUZ_TRASERA, v > 0 ? 1 : 0);
        else if ("secundaria".equals(canal)) enviar(Protocolo.CMD_LUZ_SECUNDARIA, v);
        else enviar(Protocolo.CMD_LUZ_PRINCIPAL, v);
    }
    public void borrarMetraje() {
        OutputStream o = salidaCarrete;
        if (o == null) return;
        try { synchronized (lockEnvio) { o.write(Protocolo.borrarMetraje()); o.flush(); } } catch (Exception e) { /* se reconecta */ }
    }

    private void enviar(int cmd, int sub) {
        OutputStream o = salida; byte[] k = claveSesion;
        if (o == null || k == null || !estado.sesion) return;
        try { synchronized (lockEnvio) { o.write(Protocolo.paquete(cmd, sub, idEquipo, k, k)); o.flush(); } }
        catch (Exception e) { estado.error = "No se pudo enviar la orden: " + e.getMessage(); avisar(); }
    }

    // ------------------------------------------------------------ bucles
    private void bucleControl() {
        byte[] buf = new byte[1024];
        while (vivo) {
            try {
                Socket s = fabrica.createSocket();
                s.connect(new InetSocketAddress(ip, puerto), 4000);
                s.setSoTimeout(3000);
                s.setTcpNoDelay(true);
                sock = s; salida = s.getOutputStream();
                InputStream in = s.getInputStream();
                estado.conectado = true; estado.error = ""; avisar();
                // saludo: clave de sesión aleatoria, enviada cifrada con la clave fija
                byte[] k = new byte[8];
                SecureRandom r = new SecureRandom();
                for (int i = 0; i < 8; i++) k[i] = (byte) r.nextInt(255);
                claveSesion = k; idEquipo = System.currentTimeMillis();
                synchronized (lockEnvio) { salida.write(Protocolo.paquete(Protocolo.CMD_CREAR_CLAVE, 0, idEquipo, k, Protocolo.CLAVE_PUBLICA)); salida.flush(); }
                long saludo = System.currentTimeMillis();
                while (vivo) {
                    int n;
                    try { n = in.read(buf); }
                    catch (SocketTimeoutException te) {
                        if (!estado.sesion && System.currentTimeMillis() - saludo > 8000) throw new Exception("El robot no respondió al saludo.");
                        continue;
                    }
                    if (n <= 0) throw new Exception("El robot cerró la conexión.");
                    Protocolo.rc4(buf, 0, n, Protocolo.CLAVE_PUBLICA);
                    if (buf[0] != Protocolo.HEAD || n < 6) continue;
                    int cmd = buf[3] & 255, sub = buf[5] & 255;
                    if (cmd == Protocolo.CMD_CREAR_CLAVE) {
                        if (sub == 1) { estado.sesion = true; estado.error = ""; avisar(); }
                        else throw new Exception("El robot rechazó la sesión (código " + sub + ").");
                    } else if (cmd == Protocolo.CMD_TELEMETRIA && n >= 18) {
                        int largo = Protocolo.u16(buf, 1);
                        if (largo + 1 <= n && Protocolo.crc16(buf, largo + 1) == Protocolo.u16(buf, 16)) {
                            estado.giro = Protocolo.flotante(buf, 4);
                            estado.inclinacion = Protocolo.flotante(buf, 8);
                            estado.presion = Protocolo.flotante(buf, 12);
                            avisar();
                        }
                    }
                }
            } catch (Exception e) {
                if (vivo) estado.error = e.getMessage() == null ? "Sin conexión con el robot." : e.getMessage();
            }
            estado.conectado = false; estado.sesion = false; salida = null; cerrar(sock); sock = null; avisar();
            dormir(2000);
        }
    }

    private void bucleLatido() {
        while (vivo) {
            int[] o = ordenContinua;
            if (o != null && estado.sesion) enviar(o[0], o[1]);
            dormir(1000);
        }
    }

    private void bucleCarrete() {
        byte[] buf = new byte[1024];
        while (vivo) {
            try {
                Socket s = fabrica.createSocket();
                s.connect(new InetSocketAddress(ipCarrete, puertoCarrete), 4000);
                s.setSoTimeout(3000);
                sockCarrete = s; salidaCarrete = s.getOutputStream();
                InputStream in = s.getInputStream();
                estado.carrete = true; avisar();
                while (vivo) {
                    int n;
                    try { n = in.read(buf); } catch (SocketTimeoutException te) { continue; }
                    if (n <= 0) break;
                    if (n >= 10 && buf[0] == Protocolo.HEAD && (buf[3] & 255) == Protocolo.CMD_METRAJE
                            && Protocolo.crc16(buf, 8) == Protocolo.u16(buf, 8)) {
                        estado.metraje = Protocolo.flotante(buf, 4); avisar();
                    }
                }
            } catch (Exception e) { /* el carrete puede no estar */ }
            estado.carrete = false; salidaCarrete = null; cerrar(sockCarrete); sockCarrete = null; avisar();
            dormir(2000);
        }
    }

    /** Pone la fecha y hora del equipo en una cámara (la que sale sobreimpresa en el video). Puerto 8100. */
    public static boolean sincronizarReloj(String ipCamara, SocketFactory f) {
        Socket s = null;
        try {
            s = (f != null ? f : SocketFactory.getDefault()).createSocket();
            s.connect(new InetSocketAddress(ipCamara, 8100), 3000);
            s.setSoTimeout(3000);
            OutputStream o = s.getOutputStream(); InputStream in = s.getInputStream();
            byte[] a = new byte[100], r = new byte[100];
            a[7] = 17; a[8] = 9;
            o.write(a, 1, 10); o.flush();
            if (in.read(r) <= 0) return false;
            Calendar c = Calendar.getInstance();
            a[7] = 17; a[8] = (byte) 0x89; a[9] = 0; a[10] = 6;
            a[11] = (byte) c.get(Calendar.SECOND); a[12] = (byte) c.get(Calendar.MINUTE); a[13] = (byte) c.get(Calendar.HOUR_OF_DAY);
            a[14] = (byte) c.get(Calendar.DAY_OF_MONTH); a[15] = (byte) (c.get(Calendar.MONTH) + 1); a[16] = (byte) (c.get(Calendar.YEAR) - 1900);
            o.write(a, 1, 17); o.flush();
            try { in.read(r); } catch (Exception e) { /* sin respuesta: igual queda */ }
            return true;
        } catch (Exception e) {
            return false;
        } finally { cerrar(s); }
    }

    // ------------------------------------------------------------ utilidades
    private void avisar() { if (oyente != null) try { oyente.alCambiar(estado); } catch (Exception e) { /* nada */ } }
    private static void cerrar(Socket s) { if (s != null) try { s.close(); } catch (Exception e) { /* nada */ } }
    private static void dormir(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
    private static void hilo(String n, Runnable r) { Thread t = new Thread(r, n); t.setDaemon(true); t.start(); }
}
