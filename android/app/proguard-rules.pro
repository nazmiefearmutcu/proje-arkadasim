# WebView'a açılan köprü: yöntem adları JavaScript'ten çağrılır, R8 bunları silmemeli ya da yeniden adlandırmamalı.
-keepclassmembers class tr.com.projearkadasim.WebBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
