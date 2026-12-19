package com.zmlkit.bomarkdown;

import android.app.*;
import android.content.Intent;
import android.graphics.*;
import android.os.*;
import android.util.AtomicFile;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import org.json.JSONObject;
import static java.nio.charset.StandardCharsets.UTF_8;

public class MainActivity extends Activity {
    private EditText editor;
    private TextView title;
    private Button toggle;
    private WebView preview;
    private File current;
    private boolean ready, editing, changed;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable autosave = () -> save();
    private static final String WELCOME = "Welcome to Bo Markdown.md";

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private void notice(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
    private Button button(String text, View.OnClickListener action) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setBackgroundColor(Color.TRANSPARENT);
        b.setTextColor(0xff2045d8);
        b.setOnClickListener(action);
        return b;
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.WHITE);
        root.setOnApplyWindowInsetsListener((v, i) -> {
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(),
                i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
            return i;
        });
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.addView(button("Files", v -> library()));
        title = new TextView(this);
        title.setSingleLine();
        title.setEllipsize(android.text.TextUtils.TruncateAt.END);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(0xff151c33);
        bar.addView(title, new LinearLayout.LayoutParams(0,-2,1));
        toggle = button("Edit", v -> { if (save()) mode(!editing); });
        bar.addView(toggle);
        Button more = button("⋮", this::menu);
        more.setTextSize(24);
        more.setContentDescription("Document actions");
        bar.addView(more,dp(48),dp(52));
        root.addView(bar);
        editor = new EditText(this);
        editor.setGravity(Gravity.TOP);
        editor.setTypeface(Typeface.MONOSPACE);
        editor.setTextSize(16);
        editor.setPadding(dp(18),dp(14),dp(18),dp(32));
        editor.setBackgroundColor(Color.WHITE);
        editor.addTextChangedListener(new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence s,int a,int b,int c) {}
            public void onTextChanged(CharSequence s,int a,int b,int c) {}
            public void afterTextChanged(android.text.Editable s) {
                changed = true;
                handler.removeCallbacks(autosave);
                handler.postDelayed(autosave,500);
            }
        });
        root.addView(editor,-1,-1);
        preview = new WebView(this);
        preview.getSettings().setJavaScriptEnabled(true);
        preview.getSettings().setAllowContentAccess(false);
        preview.getSettings().setAllowFileAccess(false);
        preview.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                if (request.hasGesture() && ("https".equals(scheme) || "http".equals(scheme))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,request.getUrl())); }
                    catch (Exception e) { notice("No browser available"); }
                }
                return true;
            }
            @Override public void onPageFinished(WebView v,String url) {
                ready = true;
                if (!editing) render();
            }
        });
        root.addView(preview,-1,-1);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().getInsetsController().setSystemBarsAppearance(
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        }
        preview.loadUrl("file:///android_asset/preview.html");
        File welcome = new File(getFilesDir(),WELCOME);
        try {
            if (!welcome.exists()) write(welcome,read(getAssets().open("Welcome.md")));
            File last = new File(getFilesDir(),getPreferences(0).getString("last",WELCOME));
            open(last.exists() ? last : welcome, getPreferences(0).getBoolean("editing",false));
        } catch(IOException e) { notice("Cannot open notebook"); }
    }
    private void render() {
        if (!ready || current == null) return;
        preview.evaluateJavascript("void renderPreview("+JSONObject.quote(editor.getText().toString())+
                ","+WELCOME.equals(current.getName())+")",null);
    }
    private void mode(boolean edit) {
        editing = edit;
        editor.setVisibility(edit ? View.VISIBLE : View.GONE);
        preview.setVisibility(edit ? View.GONE : View.VISIBLE);
        toggle.setText(edit ? "Preview" : "Edit");
        android.view.inputmethod.InputMethodManager keyboard =
            getSystemService(android.view.inputmethod.InputMethodManager.class);
        if (edit) {
            editor.requestFocus();
            editor.post(() -> keyboard.showSoftInput(editor, 0));
        } else {
            keyboard.hideSoftInputFromWindow(editor.getWindowToken(), 0);
            render();
        }
        getPreferences(0).edit().putBoolean("editing",edit).apply();
    }
    private void menu(View anchor) {
        PopupMenu popup = new PopupMenu(this,anchor);
        for (String item : new String[]{"New document","Import a copy","Export Markdown","Rename"})
            popup.getMenu().add(item);
        popup.setOnMenuItemClickListener(item -> {
            if (!save()) return true;
            switch(item.getTitle().toString()) {
                case "New document": create("Untitled",""); break;
                case "Import a copy": startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),1); break;
                case "Export Markdown": startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .setType("text/markdown").putExtra(Intent.EXTRA_TITLE,current.getName()),2); break;
                case "Rename":
                    if (WELCOME.equals(current.getName())) { notice("Export the welcome document to make a named copy."); break; }
                    EditText name = new EditText(this);
                    name.setSingleLine();
                    name.setText(title.getText());
                    new AlertDialog.Builder(this).setTitle("Rename").setView(name).setNegativeButton("Cancel",null)
                        .setPositiveButton("Save",(d,w)->{
                            String base = clean(name.getText().toString());
                            if (base.isEmpty()) { notice("Enter a name"); return; }
                            File target = new File(getFilesDir(),base+".md");
                            if (!target.equals(current) && (target.exists() || !current.renameTo(target))) {
                                notice("Cannot rename. Choose a different name."); return;
                            }
                            select(target);
                        }).show();
            }
            return true;
        });
        popup.show();
    }
    private void library() {
        if (!save()) return;
        File[] files = getFilesDir().listFiles((dir,n)->n.endsWith(".md"));
        if (files == null) return;
        Arrays.sort(files, Comparator.comparing((File f)->WELCOME.equals(f.getName()))
                .thenComparing(Comparator.comparingLong(File::lastModified).reversed()));
        String[] names = new String[files.length];
        for(int i=0;i<files.length;i++) names[i]=files[i].getName();
        new AlertDialog.Builder(this).setTitle("On this device").setItems(names,(d,i)->open(files[i],false))
            .setPositiveButton("New",(d,i)->create("Untitled","")).show();
    }
    private static String read(InputStream stream) throws IOException {
        try(InputStream in=stream; ByteArrayOutputStream out=new ByteArrayOutputStream()) {
            byte[] buf=new byte[8192];
            for(int n;(n=in.read(buf))!=-1;) {
                if(out.size()+n>4*1024*1024) throw new IOException("File exceeds 4 MB");
                out.write(buf,0,n);
            }
            return out.toString("UTF-8");
        }
    }
    private static void write(File f,String text) throws IOException {
        AtomicFile file = new AtomicFile(f);
        FileOutputStream out=file.startWrite();
        try { out.write(text.getBytes(UTF_8)); file.finishWrite(out); }
        catch(IOException e) { file.failWrite(out); throw e; }
    }
    private void select(File f) {
        current=f;
        title.setText(f.getName().replaceFirst("[.]md$",""));
        getPreferences(0).edit().putString("last",f.getName()).apply();
    }
    private void open(File file,boolean edit) {
        try {
            String text=read(new FileInputStream(file));
            select(file);
            editor.setText(text);
            changed=false;
            preview.scrollTo(0,0);
            mode(edit);
        } catch(IOException e) { notice("Cannot open file: "+e.getMessage()); }
    }
    private String clean(String line) {
        String s=line.replaceAll("[^\\p{L}\\p{N} _-]","").trim();
        return s.substring(0,Math.min(s.length(),55));
    }
    private File available(String base) {
        File file=new File(getFilesDir(),base+".md");
        for(int n=2;file.exists();n++) file=new File(getFilesDir(),base+" "+n+".md");
        return file;
    }
    private void create(String name,String text) {
        try {
            File file=available(name);
            write(file,text);
            open(file,text.isEmpty());
        } catch(IOException e) { notice("Cannot create file"); }
    }
    private boolean save() {
        if (!changed || current==null) return true;
        String text=editor.getText().toString();
        try {
            if (text.getBytes(UTF_8).length>4194304) throw new IOException("File exceeds 4 MB");
            write(current,text);
            changed=false;
            if(current.getName().matches("Untitled( [0-9]+)?[.]md")) {
                String name=clean(text.split("\n",2)[0]);
                if(!name.isEmpty()) {
                    File target=available(name);
                    if(current.renameTo(target)) select(target);
                }
            }
            return true;
        } catch(IOException e) { notice("Save failed: "+e.getMessage()); return false; }
    }
    @Override protected void onPause() { save(); super.onPause(); }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(result!=RESULT_OK || data==null || data.getData()==null) return;
        try {
            if(request==1) {
                String text=read(getContentResolver().openInputStream(data.getData()));
                String name=clean(text.split("\n",2)[0]);
                create(name.isEmpty()?"Imported":name,text);
            } else if(request==2) {
                try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")) {
                    out.write(editor.getText().toString().getBytes(UTF_8));
                }
                notice("Exported");
            }
        } catch(Exception e) { notice("File operation failed: "+e.getMessage()); }
    }
}
