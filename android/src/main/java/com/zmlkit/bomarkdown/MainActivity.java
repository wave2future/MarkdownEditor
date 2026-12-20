package com.zmlkit.bomarkdown;

import android.app.*;
import android.content.Context;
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

    @Override protected void attachBaseContext(Context base) {
        super.attachBaseContext(AppLanguage.localized(base));
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private void notice(int s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
    private Button button(String text, View.OnClickListener action) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setMaxLines(2);
        b.setMaxWidth(getResources().getDisplayMetrics().widthPixels / 3);
        b.setEllipsize(android.text.TextUtils.TruncateAt.END);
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
        bar.addView(button(getString(R.string.files), v -> library()));
        title = new TextView(this);
        title.setSingleLine();
        title.setEllipsize(android.text.TextUtils.TruncateAt.END);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(0xff151c33);
        bar.addView(title, new LinearLayout.LayoutParams(0,-2,1));
        toggle = button(getString(R.string.edit), v -> { if (save()) mode(!editing); });
        bar.addView(toggle);
        Button more = button("⋮", this::menu);
        more.setTextSize(24);
        more.setContentDescription(getString(R.string.actions));
        bar.addView(more,dp(48),dp(52));
        root.addView(bar);
        editor = new EditText(this);
        // Keep Markdown punctuation, fenced code and math stable in RTL interfaces.
        editor.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        editor.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG_LTR);
        editor.setGravity(Gravity.TOP | Gravity.START);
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
                    catch (Exception e) { notice(R.string.no_browser); }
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
        } catch(IOException e) { notice(R.string.open_notebook); }
    }
    private void render() {
        if (!ready || current == null) return;
        String language = getResources().getConfiguration().getLocales().get(0).toLanguageTag();
        preview.evaluateJavascript("void renderPreview("+JSONObject.quote(editor.getText().toString())+
                ","+WELCOME.equals(current.getName())+","+JSONObject.quote(language)+")",null);
    }
    private void mode(boolean edit) {
        editing = edit;
        editor.setVisibility(edit ? View.VISIBLE : View.GONE);
        preview.setVisibility(edit ? View.GONE : View.VISIBLE);
        toggle.setText(edit ? R.string.preview : R.string.edit);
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
        for (int id : new int[]{R.string.new_document, R.string.import_copy,
                R.string.export_markdown, R.string.rename, R.string.language}) {
            popup.getMenu().add(Menu.NONE, id, Menu.NONE, id);
        }
        popup.setOnMenuItemClickListener(item -> {
            if (!save()) return true;
            int id = item.getItemId();
            if (id == R.string.language) {
                AppLanguage.show(this);
            } else if (id == R.string.new_document) {
                create("Untitled","");
            } else if (id == R.string.import_copy) {
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),1);
            } else if (id == R.string.export_markdown) {
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .setType("text/markdown").putExtra(Intent.EXTRA_TITLE,displayName(current)),2);
            } else if (id == R.string.rename) {
                if (WELCOME.equals(current.getName())) { notice(R.string.welcome_export); return true; }
                EditText name = new EditText(this);
                name.setSingleLine();
                name.setText(title.getText());
                new AlertDialog.Builder(this).setTitle(R.string.rename).setView(name).setNegativeButton(R.string.cancel,null)
                    .setPositiveButton(R.string.save,(d,w)->{
                        String base = clean(name.getText().toString());
                        if (base.isEmpty()) { notice(R.string.enter_name); return; }
                        File target = new File(getFilesDir(),base+".md");
                        if (!target.equals(current) && (target.exists() || !current.renameTo(target))) {
                            notice(R.string.rename_failed); return;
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
        for(int i=0;i<files.length;i++) names[i]=displayName(files[i]);
        new AlertDialog.Builder(this).setTitle(R.string.on_device).setItems(names,(d,i)->open(files[i],false))
            .setPositiveButton(R.string.new_document_short,(d,i)->create("Untitled","")).show();
    }
    // Untitled is the stable internal marker used for first-line auto-renaming.
    private String displayName(File f) {
        String name = f.getName();
        return name.matches("Untitled( [0-9]+)?[.]md")
            ? getString(R.string.untitled) + name.substring("Untitled".length()) : name;
    }

    private static final class TooLarge extends IOException {}

    private static String read(InputStream stream) throws IOException {
        try(InputStream in=stream; ByteArrayOutputStream out=new ByteArrayOutputStream()) {
            byte[] buf=new byte[8192];
            for(int n;(n=in.read(buf))!=-1;) {
                if(out.size()+n>4*1024*1024) throw new TooLarge();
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
        title.setText(displayName(f).replaceFirst("[.]md$",""));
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
        } catch(IOException e) { notice(e instanceof TooLarge ? R.string.large_file : R.string.open_failed); }
    }
    private String clean(String line) {
        String s=line.replaceAll("[^\\p{L}\\p{M}\\p{N} _-]","").trim();
        return s.substring(0,s.offsetByCodePoints(0,Math.min(s.codePointCount(0,s.length()),55)));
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
        } catch(IOException e) { notice(R.string.create_failed); }
    }
    private boolean save() {
        if (!changed || current==null) return true;
        String text=editor.getText().toString();
        try {
            if (text.getBytes(UTF_8).length>4194304) throw new TooLarge();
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
        } catch(IOException e) { notice(e instanceof TooLarge ? R.string.large_file : R.string.save_failed); return false; }
    }
    @Override protected void onPause() { save(); super.onPause(); }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(result!=RESULT_OK || data==null || data.getData()==null) return;
        try {
            if(request==1) {
                String text=read(getContentResolver().openInputStream(data.getData()));
                String name=clean(text.split("\n",2)[0]);
                create(name.isEmpty()?getString(R.string.imported):name,text);
            } else if(request==2) {
                try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")) {
                    out.write(editor.getText().toString().getBytes(UTF_8));
                }
                notice(R.string.exported);
            }
        } catch(Exception e) { notice(e instanceof TooLarge ? R.string.large_file : R.string.operation_failed); }
    }
}
