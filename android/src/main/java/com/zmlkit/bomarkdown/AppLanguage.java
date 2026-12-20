package com.zmlkit.bomarkdown;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.LocaleManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.content.res.XmlResourceParser;
import android.os.Build;
import android.os.LocaleList;
import android.text.BidiFormatter;

import org.xmlpull.v1.XmlPullParser;
import org.xmlpull.v1.XmlPullParserException;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Locale;

/** Use the same locale list for Android system settings and the in-app picker. */
final class AppLanguage {
    private static final String KEY = "language";

    private static SharedPreferences settings(Context context) {
        return context.getSharedPreferences("appearance", Context.MODE_PRIVATE);
    }

    static Context localized(Context base) {
        if (Build.VERSION.SDK_INT >= 33) return base;
        String tag = settings(base).getString(KEY, "");
        if (tag.isEmpty()) return base;
        Configuration override = new Configuration(base.getResources().getConfiguration());
        override.setLocale(Locale.forLanguageTag(tag));
        return base.createConfigurationContext(override);
    }

    static void show(Activity activity) {
        ArrayList<String> tags = new ArrayList<>();
        ArrayList<String> names = new ArrayList<>();
        tags.add("");
        names.add(activity.getString(R.string.follow_system));
        BidiFormatter bidi = BidiFormatter.getInstance(
            activity.getResources().getConfiguration().getLocales().get(0));
        try (XmlResourceParser parser = activity.getResources().getXml(R.xml.locales_config)) {
            while (parser.next() != XmlPullParser.END_DOCUMENT) {
                if (parser.getEventType() != XmlPullParser.START_TAG || !"locale".equals(parser.getName())) continue;
                String tag = parser.getAttributeValue("http://schemas.android.com/apk/res/android", "name");
                Locale locale = Locale.forLanguageTag(tag);
                tags.add(locale.toLanguageTag());
                names.add(bidi.unicodeWrap(locale.getDisplayName(locale)));
            }
        } catch (XmlPullParserException | IOException e) {
            throw new IllegalStateException("Cannot read locales_config.xml", e);
        }

        String current;
        if (Build.VERSION.SDK_INT >= 33) {
            LocaleList locales = activity.getSystemService(LocaleManager.class).getApplicationLocales();
            current = locales.isEmpty() ? "" : locales.get(0).toLanguageTag();
        } else {
            current = settings(activity).getString(KEY, "");
        }
        new AlertDialog.Builder(activity)
            .setTitle(R.string.language)
            .setSingleChoiceItems(names.toArray(new String[0]), tags.indexOf(current), (dialog, index) -> {
                dialog.dismiss();
                String tag = tags.get(index);
                if (current.equals(tag)) return;
                if (Build.VERSION.SDK_INT >= 33) {
                    activity.getSystemService(LocaleManager.class)
                        .setApplicationLocales(LocaleList.forLanguageTags(tag));
                } else {
                    settings(activity).edit().putString(KEY, tag).apply();
                    activity.recreate();
                }
            })
            .setNegativeButton(R.string.cancel, null)
            .show();
    }
}
