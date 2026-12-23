package com.hydrorov.analisis.robot;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.net.Uri;
import android.view.TextureView;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import org.videolan.libvlc.LibVLC;
import org.videolan.libvlc.Media;
import org.videolan.libvlc.MediaPlayer;
import org.videolan.libvlc.util.VLCVideoLayout;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;

/**
 * Video en vivo de la cámara del robot (RTSP por TCP) con LibVLC, dibujado encima del programa web en el
 * recuadro que indica el módulo Inspección. Toma fotos del cuadro actual y graba el video a MP4 en el equipo.
 */
public class VideoVivo {
    private final Activity act;
    private LibVLC vlc;
    private MediaPlayer mp;
    private VLCVideoLayout capa;
    private String url;
    private String grabando;          // ruta del MP4 en curso
    private long inicioGrabacion;

    public VideoVivo(Activity act) { this.act = act; }

    /** Abre (o cambia) el video. x, y, w, h en píxeles de pantalla relativos al contenedor del programa. */
    public void abrir(ViewGroup padre, String url, int x, int y, int w, int h) {
        this.url = url;
        if (vlc == null) {
            ArrayList<String> op = new ArrayList<>();
            op.add("--rtsp-tcp");
            op.add("--network-caching=300");
            op.add("--no-audio");
            op.add("--drop-late-frames");
            op.add("--skip-frames");
            vlc = new LibVLC(act, op);
            mp = new MediaPlayer(vlc);
            capa = new VLCVideoLayout(act);
            capa.setBackgroundColor(Color.BLACK);
            padre.addView(capa, new FrameLayout.LayoutParams(Math.max(1, w), Math.max(1, h)));
            mp.attachViews(capa, null, false, true);   // TextureView: permite tomar fotos del cuadro
        }
        posicion(x, y, w, h);
        reproducir(null);
    }

    public void posicion(int x, int y, int w, int h) {
        if (capa == null) return;
        ViewGroup.LayoutParams lp = capa.getLayoutParams();
        lp.width = Math.max(1, w); lp.height = Math.max(1, h);
        capa.setLayoutParams(lp);
        capa.setX(x); capa.setY(y);
        capa.setVisibility(w > 1 && h > 1 ? View.VISIBLE : View.INVISIBLE);
        capa.bringToFront();
    }

    private void reproducir(String salida) {
        if (mp == null || url == null) return;
        Media m = new Media(vlc, Uri.parse(url));
        m.setHWDecoderEnabled(true, false);
        m.addOption(":network-caching=300");
        if (salida != null) {
            m.addOption(":sout=#duplicate{dst=display,dst=std{access=file,mux=mp4,dst='" + salida + "'}}");
            m.addOption(":sout-keep");
        }
        mp.setMedia(m);
        m.release();
        mp.play();
    }

    public void cerrar() {
        if (grabando != null) detenerGrabacion();
        if (mp != null) { mp.stop(); mp.detachViews(); mp.release(); mp = null; }
        if (vlc != null) { vlc.release(); vlc = null; }
        if (capa != null) { ViewGroup p = (ViewGroup) capa.getParent(); if (p != null) p.removeView(capa); capa = null; }
    }

    public boolean reproduciendo() { return mp != null && mp.isPlaying(); }

    /** Foto del cuadro actual con un sello de texto (informe, tramo, metraje, fecha) en la esquina inferior. */
    public File foto(File destino, String[] sello) throws Exception {
        TextureView tv = buscarTextura(capa);
        if (tv == null || !tv.isAvailable()) throw new Exception("Todavía no hay imagen de la cámara.");
        Bitmap b = tv.getBitmap();
        if (b == null) throw new Exception("No se pudo tomar la imagen de la cámara.");
        if (sello != null && sello.length > 0) {
            Canvas c = new Canvas(b);
            float tam = Math.max(14f, b.getHeight() / 32f);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setTypeface(Typeface.MONOSPACE); p.setTextSize(tam); p.setColor(Color.WHITE);
            p.setShadowLayer(3f, 1f, 1f, Color.BLACK);
            float yy = b.getHeight() - tam * 0.6f;
            for (int i = sello.length - 1; i >= 0; i--) { c.drawText(sello[i], tam * 0.6f, yy, p); yy -= tam * 1.25f; }
        }
        try (FileOutputStream o = new FileOutputStream(destino)) { b.compress(Bitmap.CompressFormat.JPEG, 90, o); }
        b.recycle();
        return destino;
    }

    public void iniciarGrabacion(File destino) {
        grabando = destino.getAbsolutePath(); inicioGrabacion = System.currentTimeMillis();
        if (mp != null) mp.stop();
        reproducir(grabando);
    }

    /** Detiene la grabación (cierra el MP4) y sigue mostrando el video. Devuelve {ruta, segundos}. */
    public String[] detenerGrabacion() {
        String r = grabando; long s = (System.currentTimeMillis() - inicioGrabacion) / 1000;
        grabando = null;
        if (mp != null) { mp.stop(); reproducir(null); }
        return r == null ? null : new String[]{r, String.valueOf(s)};
    }

    public boolean grabando() { return grabando != null; }
    public double segundosGrabados() { return grabando == null ? 0 : (System.currentTimeMillis() - inicioGrabacion) / 1000.0; }

    private static TextureView buscarTextura(View v) {
        if (v instanceof TextureView) return (TextureView) v;
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) { TextureView t = buscarTextura(g.getChildAt(i)); if (t != null) return t; }
        }
        return null;
    }
}
