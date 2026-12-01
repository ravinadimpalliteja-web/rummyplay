package com.royalclubgames.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.CancellationSignal;

import androidx.core.content.ContextCompat;
import androidx.credentials.CreateCredentialResponse;
import androidx.credentials.CreatePasswordRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.GetPasswordOption;
import androidx.credentials.PasswordCredential;
import androidx.credentials.exceptions.CreateCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.Executor;

/**
 * Sign in without retyping (web/src/lib/credentials.ts):
 *  - save: Android's own "Save password for Ambaro?" sheet (Credential Manager → Google Password Manager). The
 *    password is kept by Google behind the phone's screen lock, never by the app.
 *  - get: Android's "Continue as …" sheet with the saved account; returns the username and password to sign in with.
 *  - setLastUser / getLastUser: the last username, in the app's own settings, which Android's backup restores after
 *    a reinstall (so the sign-in screen can open with it filled in).
 * Copied into the Android project and registered in MainActivity by .github/workflows/android-app.yml.
 */
@CapacitorPlugin(name = "AmbaroCredentials")
public class AmbaroCredentials extends Plugin {
    private static final String PREFS = "ambaro", LAST_USER = "last_user";

    private Executor main() { return ContextCompat.getMainExecutor(getContext()); }

    @PluginMethod
    public void save(final PluginCall call) {
        String user = call.getString("username"), pass = call.getString("password");
        if (user == null || user.isEmpty() || pass == null || pass.isEmpty() || getActivity() == null) { call.reject("missing"); return; }
        CredentialManager.create(getContext()).createCredentialAsync(getActivity(), new CreatePasswordRequest(user, pass), new CancellationSignal(), main(),
            new CredentialManagerCallback<CreateCredentialResponse, CreateCredentialException>() {
                @Override public void onResult(CreateCredentialResponse result) { call.resolve(); }
                @Override public void onError(CreateCredentialException e) { call.reject(e.getType(), e); }
            });
    }

    @PluginMethod
    public void get(final PluginCall call) {
        if (getActivity() == null) { call.reject("none"); return; }
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(new GetPasswordOption()).build();
        CredentialManager.create(getContext()).getCredentialAsync(getActivity(), request, new CancellationSignal(), main(),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override public void onResult(GetCredentialResponse result) {
                    Credential c = result.getCredential();
                    if (!(c instanceof PasswordCredential)) { call.reject("none"); return; }
                    JSObject out = new JSObject();
                    out.put("username", ((PasswordCredential) c).getId());
                    out.put("password", ((PasswordCredential) c).getPassword());
                    call.resolve(out);
                }
                @Override public void onError(GetCredentialException e) {
                    call.reject(e instanceof NoCredentialException ? "none" : e instanceof GetCredentialCancellationException ? "cancelled" : "error", e);
                }
            });
    }

    @PluginMethod
    public void setLastUser(PluginCall call) {
        String user = call.getString("username");
        SharedPreferences.Editor ed = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        if (user == null || user.isEmpty()) ed.remove(LAST_USER); else ed.putString(LAST_USER, user);
        ed.apply();
        call.resolve();
    }

    @PluginMethod
    public void getLastUser(PluginCall call) {
        JSObject out = new JSObject();
        out.put("username", getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(LAST_USER, null));
        call.resolve(out);
    }
}
