package tr.com.projearkadasim

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File

/** Metin dosyasını telefonun İndirilenler klasörüne yazar (ör. iki adımlı doğrulama kurtarma kodları). */
object FileSaver {
    /** Başarılıysa kullanıcıya gösterilecek dosya adını, değilse null döner. */
    fun saveText(context: Context, requestedName: String, content: String): String? {
        val name = DownloadNames.sanitize(requestedName)
        return runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                // Android 10+: izin gerekmez; dosya MediaStore üzerinden herkese açık İndirilenler'e gider.
                val resolver = context.contentResolver
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name)
                    put(MediaStore.Downloads.MIME_TYPE, "text/plain")
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return null
                resolver.openOutputStream(uri)?.use { it.write(content.toByteArray(Charsets.UTF_8)) } ?: return null
                values.clear()
                values.put(MediaStore.Downloads.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
            } else {
                // Android 7–9: depolama izni istemeden uygulamanın kendi İndirilenler klasörüne yazılır.
                val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return null
                File(dir, name).writeText(content, Charsets.UTF_8)
            }
            name
        }.getOrNull()
    }
}
