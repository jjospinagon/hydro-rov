package com.hydrorov.analisis;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.hydrorov.analisis.robot.RobotPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RobotPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
