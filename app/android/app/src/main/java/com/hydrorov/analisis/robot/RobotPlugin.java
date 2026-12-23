package com.hydrorov.analisis.robot;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.util.Base64;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebView;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.RandomAccessFile;

import javax.net.SocketFactory;

/**
 * Puente entre el módulo Inspección en campo (programa web) y el robot: control, sensores, metraje, video, fotos,
 * grabación y archivos guardados en el equipo mientras no hay señal.
 */
@CapacitorPlugin(name = "Robot")
public class RobotPlugin extends Plugin {
    private RobotCliente robot;
    private VideoVivo video;
    private Network redRobot;
    private long ultimoAviso;

    // ------------------------------------------------------------ robot
    @PluginMethod
    public void conectar(PluginCall call) {
        String ip = call.getString("ip", "192.168.1.50");
        int puerto = call.getInt("puerto", 2000);
        String ipCarrete = call.getString("ipCarrete", "192.168.1.2");
        int puertoCarrete = call.getInt("puertoCarrete", 8080);
        if (robot != null) robot.detener();
        SocketFactory f = enlazarWifi(true);
        robot = new RobotCliente(ip, puerto, ipCarrete, puertoCarrete, f, this::avisarEstado);
        robot.iniciar();
        JSArray cams = call.getArray("camaras");
        final SocketFactory ff = f;
        if (cams != null) new Thread(() -> {
            try { for (int i = 0; i < cams.length(); i++) RobotCliente.sincronizarReloj(cams.getString(i), ff); } catch (Exception e) { /* nada */ }
        }).start();
        JSObject r = new JSObject(); r.put("ok", true); r.put("wifi", redRobot != null);
        call.resolve(r);
    }

    @PluginMethod
    public void desconectar(PluginCall call) {
        if (robot != null) { robot.detener(); robot = null; }
        enlazarWifi(false);
        call.resolve();
    }

    @PluginMethod public void mover(PluginCall call) { if (robot != null) robot.mover(call.getString("dir", ""), call.getInt("vel", 0)); call.resolve(); }
    @PluginMethod public void parar(PluginCall call) { if (robot != null) robot.parar(); call.resolve(); }
    @PluginMethod public void camara(PluginCall call) { if (robot != null) robot.camara(call.getString("accion", "parar")); call.resolve(); }
    @PluginMethod public void luz(PluginCall call) { if (robot != null) robot.luz(call.getString("canal", "principal"), call.getInt("valor", 0)); call.resolve(); }
    @PluginMethod public void borrarMetraje(PluginCall call) { if (robot != null) robot.borrarMetraje(); call.resolve(); }
    @PluginMethod public void estado(PluginCall call) { call.resolve(estadoJS()); }

    private JSObject estadoJS() {
        JSObject o = new JSObject();
        RobotCliente.Estado e = robot == null ? null : robot.estado;
        o.put("conectado", e != null && e.conectado);
        o.put("sesion", e != null && e.sesion);
        o.put("carrete", e != null && e.carrete);
        if (e != null) {
            if (e.giro != null) o.put("giro", e.giro);
            if (e.inclinacion != null) o.put("inclinacion", e.inclinacion);
            if (e.presion != null) o.put("presion", e.presion);
            if (e.metraje != null) o.put("metraje", e.metraje);
            o.put("error", e.error);
        }
        o.put("grabando", video != null && video.grabando());
        o.put("segundos", video == null ? 0 : video.segundosGrabados());
        o.put("video", video != null && video.reproduciendo());
        o.put("wifi", redRobot != null);
        return o;
    }

    private void avisarEstado(RobotCliente.Estado e) {
        long t = System.currentTimeMillis();
        if (t - ultimoAviso < 200) return;
        ultimoAviso = t;
        notifyListeners("estado", estadoJS());
    }

    /** Amarra la app a la red Wi-Fi del robot (que no tiene internet) para que el celular no use los datos móviles. */
    private SocketFactory enlazarWifi(boolean si) {
        ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return null;
        if (!si) { cm.bindProcessToNetwork(null); redRobot = null; return null; }
        for (Network n : cm.getAllNetworks()) {
            NetworkCapabilities c = cm.getNetworkCapabilities(n);
            if (c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                redRobot = n; cm.bindProcessToNetwork(n); return n.getSocketFactory();
            }
        }
        return null;
    }

    // ------------------------------------------------------------ video
    @PluginMethod
    public void videoAbrir(PluginCall call) {
        String url = call.getString("url", "rtsp://192.168.1.100/main");
        int[] r = rect(call);
        getActivity().runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                ViewGroup padre = (ViewGroup) wv.getParent();
                if (video == null) video = new VideoVivo(getActivity());
                video.abrir(padre, url, r[0], r[1], r[2], r[3]);
                getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                call.resolve();
            } catch (Exception e) { call.reject("No se pudo abrir el video: " + e.getMessage()); }
        });
    }

    @PluginMethod
    public void videoPosicion(PluginCall call) {
        int[] r = rect(call);
        getActivity().runOnUiThread(() -> { if (video != null) video.posicion(r[0], r[1], r[2], r[3]); call.resolve(); });
    }

    @PluginMethod
    public void videoCerrar(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject o = new JSObject();
            if (video != null) {
                if (video.grabando()) { String[] g = video.detenerGrabacion(); if (g != null) { o.put("ruta", g[0]); o.put("segundos", Double.parseDouble(g[1])); } }
                video.cerrar(); video = null;
            }
            getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve(o);
        });
    }

    /** Píxeles de pantalla a partir del recuadro en píxeles CSS del programa web. */
    private int[] rect(PluginCall call) {
        float d = getContext().getResources().getDisplayMetrics().density;
        WebView wv = getBridge().getWebView();
        double x = call.getDouble("x", 0.0), y = call.getDouble("y", 0.0), w = call.getDouble("w", 0.0), h = call.getDouble("h", 0.0);
        return new int[]{(int) Math.round(wv.getX() + x * d), (int) Math.round(wv.getY() + y * d), (int) Math.round(w * d), (int) Math.round(h * d)};
    }

    @PluginMethod
    public void foto(PluginCall call) {
        String nombre = nombreSeguro(call.getString("nombre", "foto-" + System.currentTimeMillis() + ".jpg"));
        JSArray s = call.getArray("sello");
        getActivity().runOnUiThread(() -> {
            try {
                if (video == null) throw new Exception("El video no está abierto.");
                String[] sello = new String[s == null ? 0 : s.length()];
                for (int i = 0; i < sello.length; i++) sello[i] = s.getString(i);
                File f = video.foto(new File(carpeta(), nombre), sello);
                JSObject o = new JSObject(); o.put("ruta", f.getName()); o.put("bytes", f.length()); o.put("mini", miniatura(f));
                call.resolve(o);
            } catch (Exception e) { call.reject(e.getMessage() == null ? "No se pudo tomar la foto." : e.getMessage()); }
        });
    }

    @PluginMethod
    public void grabarIniciar(PluginCall call) {
        String nombre = nombreSeguro(call.getString("nombre", "video-" + System.currentTimeMillis() + ".mp4"));
        getActivity().runOnUiThread(() -> {
            if (video == null) { call.reject("El video no está abierto."); return; }
            video.iniciarGrabacion(new File(carpeta(), nombre));
            JSObject o = new JSObject(); o.put("ruta", nombre); call.resolve(o);
        });
    }

    @PluginMethod
    public void grabarDetener(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (video == null || !video.grabando()) { call.reject("No hay una grabación en curso."); return; }
            String[] g = video.detenerGrabacion();
            File f = new File(g[0]);
            // el MP4 se termina de escribir al detener; se espera un instante antes de medirlo
            new Thread(() -> {
                try { Thread.sleep(1200); } catch (InterruptedException e) { /* nada */ }
                JSObject o = new JSObject(); o.put("ruta", f.getName()); o.put("segundos", Double.parseDouble(g[1])); o.put("bytes", f.length());
                call.resolve(o);
            }).start();
        });
    }

    // ------------------------------------------------------------ archivos guardados en el equipo
    @PluginMethod
    public void leer(PluginCall call) {
        try {
            File f = new File(carpeta(), nombreSeguro(call.getString("ruta", "")));
            if (!f.exists()) { call.reject("El archivo ya no está en el equipo."); return; }
            long ini = call.getLong("inicio", 0L);
            int largo = call.getInt("largo", (int) Math.min(f.length(), 4 * 1024 * 1024));
            long total = f.length();
            int n = (int) Math.max(0, Math.min(largo, total - ini));
            byte[] b = new byte[n];
            try (RandomAccessFile r = new RandomAccessFile(f, "r")) { r.seek(ini); r.readFully(b); }
            JSObject o = new JSObject(); o.put("b64", Base64.encodeToString(b, Base64.NO_WRAP)); o.put("total", total);
            call.resolve(o);
        } catch (Exception e) { call.reject("No se pudo leer el archivo: " + e.getMessage()); }
    }

    @PluginMethod
    public void info(PluginCall call) {
        File f = new File(carpeta(), nombreSeguro(call.getString("ruta", "")));
        JSObject o = new JSObject(); o.put("existe", f.exists()); o.put("bytes", f.exists() ? f.length() : 0);
        if (f.exists() && f.getName().endsWith(".jpg")) o.put("mini", miniatura(f));
        call.resolve(o);
    }

    @PluginMethod
    public void borrar(PluginCall call) {
        File f = new File(carpeta(), nombreSeguro(call.getString("ruta", "")));
        JSObject o = new JSObject(); o.put("ok", !f.exists() || f.delete()); call.resolve(o);
    }

    @PluginMethod
    public void espacio(PluginCall call) {
        File c = carpeta(); long usado = 0; int n = 0;
        File[] l = c.listFiles(); if (l != null) for (File f : l) { usado += f.length(); n++; }
        JSObject o = new JSObject(); o.put("archivos", n); o.put("usado", usado); o.put("libre", c.getUsableSpace());
        call.resolve(o);
    }

    private File carpeta() { File c = new File(getContext().getFilesDir(), "campo"); if (!c.exists()) c.mkdirs(); return c; }
    private static String nombreSeguro(String n) {
        String s = n == null ? "" : n.replaceAll("[^A-Za-z0-9._-]", "_");
        while (s.startsWith(".")) s = s.substring(1);
        return s.isEmpty() ? "archivo" : s;
    }
    private static String miniatura(File f) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options(); o.inSampleSize = 4;
            Bitmap b = BitmapFactory.decodeFile(f.getAbsolutePath(), o);
            if (b == null) return null;
            ByteArrayOutputStream s = new ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.JPEG, 70, s); b.recycle();
            return "data:image/jpeg;base64," + Base64.encodeToString(s.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) { return null; }
    }

    @Override
    protected void handleOnDestroy() {
        if (robot != null) robot.detener();
        if (video != null) video.cerrar();
        enlazarWifi(false);
    }
}
