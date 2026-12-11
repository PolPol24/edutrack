package com.edutrack.mobile.ui

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.net.http.SslError
import android.os.Environment
import android.os.SystemClock
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.SslErrorHandler
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.edutrack.mobile.R
import com.edutrack.mobile.data.EduTrackServerPreset
import com.edutrack.mobile.data.EduTrackUrlGuard
import com.edutrack.mobile.data.PrivateAccessConfig
import com.edutrack.mobile.data.ServerPreferences
import com.edutrack.mobile.data.UrlValidationResult
import java.util.concurrent.atomic.AtomicReference

private const val SECRET_TAP_THRESHOLD = 5
private const val SECRET_TAP_WINDOW_MS = 2500L

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun EduTrackApp() {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val serverPrefs = remember { ServerPreferences(context) }

    var activeUrl by remember { mutableStateOf(serverPrefs.getServerUrl()) }
    val activeUrlRef = remember { AtomicReference(activeUrl) }
    activeUrlRef.set(activeUrl)

    var loadingProgress by remember { mutableIntStateOf(0) }
    var isLoading by remember { mutableStateOf(true) }
    var hasLoadError by remember { mutableStateOf(false) }

    // Private secret-key gate state (always starts locked and auto-locks on background/close)
    var showSecretKeyDialog by remember { mutableStateOf(false) }
    var secretKeyInput by remember { mutableStateOf("") }
    var secretKeyError by remember { mutableStateOf<String?>(null) }
    var isUrlConfigUnlocked by remember { mutableStateOf(false) }
    var urlDraft by remember { mutableStateOf(activeUrl) }
    var urlInputError by remember { mutableStateOf<String?>(null) }

    // Multi-tap detector state for discreet access on the EduTrack logo
    var brandTapCount by remember { mutableIntStateOf(0) }
    var lastBrandTapTime by remember { mutableLongStateOf(0L) }

    fun lockPrivateAccess() {
        showSecretKeyDialog = false
        isUrlConfigUnlocked = false
        secretKeyInput = ""
        secretKeyError = null
        urlInputError = null
        brandTapCount = 0
    }

    fun openSecretKeyPrompt() {
        brandTapCount = 0
        secretKeyInput = ""
        secretKeyError = null
        isUrlConfigUnlocked = false
        showSecretKeyDialog = true
    }

    fun onBrandTap() {
        val now = SystemClock.elapsedRealtime()
        brandTapCount = if (now - lastBrandTapTime <= SECRET_TAP_WINDOW_MS) {
            brandTapCount + 1
        } else {
            1
        }
        lastBrandTapTime = now
        if (brandTapCount >= SECRET_TAP_THRESHOLD) {
            openSecretKeyPrompt()
        }
    }

    // Automatically re-lock private URL access whenever the app moves to the background
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP) {
                lockPrivateAccess()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    // Pending WebView permission & file chooser callbacks
    var pendingPermissionRequest by remember { mutableStateOf<PermissionRequest?>(null) }
    var filePathCallback by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        val req = pendingPermissionRequest
        pendingPermissionRequest = null
        if (req != null) {
            if (granted) {
                req.grant(req.resources)
            } else {
                req.deny()
            }
        }
    }

    val fileChooserLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        filePathCallback?.onReceiveValue(uris.toTypedArray())
        filePathCallback = null
    }

    // Create and retain a single locked-down WebView instance
    val webView = remember {
        WebView.setWebContentsDebuggingEnabled(false)
        WebView(context).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                loadWithOverviewMode = true
                useWideViewPort = true
                builtInZoomControls = false
                displayZoomControls = false
                setSupportZoom(false)

                // Security hardening: block popups and local file/content URI access
                setSupportMultipleWindows(false)
                javaScriptCanOpenWindowsAutomatically = false
                allowFileAccess = false
                allowContentAccess = false
                cacheMode = WebSettings.LOAD_DEFAULT
            }

            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)

            setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
                if (!EduTrackUrlGuard.isAllowed(url, activeUrlRef.get())) {
                    Toast.makeText(
                        context,
                        "External downloads are disabled in EduTrack.",
                        Toast.LENGTH_SHORT
                    ).show()
                    return@setDownloadListener
                }
                enqueueAuthenticatedDownload(
                    context = context,
                    url = url,
                    userAgent = userAgent,
                    contentDisposition = contentDisposition,
                    mimeType = mimeType
                )
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    if (EduTrackUrlGuard.isAllowed(request.url, activeUrlRef.get())) {
                        return false
                    }
                    Toast.makeText(
                        context,
                        "External browsing is disabled in EduTrack.",
                        Toast.LENGTH_SHORT
                    ).show()
                    return true
                }

                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    isLoading = true
                    hasLoadError = false
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    isLoading = false
                    CookieManager.getInstance().flush()
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    if (request?.isForMainFrame == true) {
                        isLoading = false
                        hasLoadError = true
                    }
                }

                @SuppressLint("WebViewClientOnReceivedSslError")
                override fun onReceivedSslError(
                    view: WebView?,
                    handler: SslErrorHandler?,
                    error: SslError?
                ) {
                    val errorUri = error?.url?.let { Uri.parse(it) }
                    if (EduTrackUrlGuard.isAllowed(errorUri, activeUrlRef.get())) {
                        // Allow configured EduTrack server certificates (mkcert / self-signed LAN certs)
                        handler?.proceed()
                    } else {
                        handler?.cancel()
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    loadingProgress = newProgress
                    if (newProgress >= 100) {
                        isLoading = false
                    }
                }

                override fun onPermissionRequest(request: PermissionRequest?) {
                    if (request == null) return
                    if (!EduTrackUrlGuard.isAllowed(request.origin, activeUrlRef.get())) {
                        request.deny()
                        return
                    }

                    val needsCamera = request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)
                    if (needsCamera) {
                        val hasCamera = ContextCompat.checkSelfPermission(
                            context,
                            Manifest.permission.CAMERA
                        ) == PackageManager.PERMISSION_GRANTED
                        if (hasCamera) {
                            request.grant(request.resources)
                        } else {
                            pendingPermissionRequest = request
                            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                        }
                    } else {
                        request.grant(request.resources)
                    }
                }

                override fun onShowFileChooser(
                    webView: WebView?,
                    callback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    filePathCallback?.onReceiveValue(null)
                    filePathCallback = callback
                    val mimeTypes = fileChooserParams?.acceptTypes
                        ?.filter { it.isNotBlank() }
                        ?.toTypedArray()
                        ?.takeIf { it.isNotEmpty() }
                        ?: arrayOf("*/*")
                    return try {
                        fileChooserLauncher.launch(mimeTypes)
                        true
                    } catch (_: Exception) {
                        filePathCallback = null
                        false
                    }
                }
            }

            loadUrl(activeUrlRef.get())
        }
    }

    fun applyAndLoadUrl(newUrl: String, toastMessage: String) {
        activeUrl = newUrl
        activeUrlRef.set(newUrl)
        hasLoadError = false
        isLoading = true
        lockPrivateAccess()
        webView.stopLoading()
        webView.clearHistory()
        webView.loadUrl(newUrl)
        Toast.makeText(context, toastMessage, Toast.LENGTH_SHORT).show()
    }

    DisposableEffect(Unit) {
        onDispose {
            pendingPermissionRequest?.deny()
            filePathCallback?.onReceiveValue(null)
            webView.destroy()
        }
    }

    BackHandler(enabled = showSecretKeyDialog || isUrlConfigUnlocked || webView.canGoBack()) {
        when {
            showSecretKeyDialog || isUrlConfigUnlocked -> lockPrivateAccess()
            webView.canGoBack() -> webView.goBack()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
    ) {
        // Minimal branded header with no visible URL bar or server controls
        Surface(
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 2.dp
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .windowInsetsPadding(WindowInsets.statusBars)
                    .height(44.dp)
                    .padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier
                        .combinedClickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            onClick = { onBrandTap() },
                            onLongClick = { openSecretKeyPrompt() }
                        )
                        .padding(vertical = 4.dp, horizontal = 2.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(28.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(Color.White)
                            .padding(2.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.ic_edutrack_logo),
                            contentDescription = "EduTrack",
                            modifier = Modifier.fillMaxSize()
                        )
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "EduTrack",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary
                    )
                }

                IconButton(
                    onClick = {
                        hasLoadError = false
                        isLoading = true
                        if (webView.url.isNullOrBlank()) {
                            webView.loadUrl(activeUrlRef.get())
                        } else {
                            webView.reload()
                        }
                    },
                    modifier = Modifier.size(36.dp)
                ) {
                    Icon(
                        painter = painterResource(id = R.drawable.ic_refresh),
                        contentDescription = "Reload",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }
        HorizontalDivider(thickness = 0.5.dp, color = MaterialTheme.colorScheme.outlineVariant)

        // Full-height WebView container
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
        ) {
            AndroidView(
                factory = { webView },
                modifier = Modifier.fillMaxSize()
            )

            if (isLoading && loadingProgress in 1..99) {
                LinearProgressIndicator(
                    progress = { loadingProgress / 100f },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(2.5.dp)
                        .align(Alignment.TopCenter)
                )
            }

            if (hasLoadError) {
                ConnectionErrorOverlay(
                    onBrandTap = { onBrandTap() },
                    onBrandLongPress = { openSecretKeyPrompt() },
                    onRetry = {
                        hasLoadError = false
                        isLoading = true
                        webView.loadUrl(activeUrlRef.get())
                    }
                )
            }
        }
    }

    if (showSecretKeyDialog) {
        SecretKeyDialog(
            keyInput = secretKeyInput,
            errorMessage = secretKeyError,
            onKeyInputChange = { updated ->
                secretKeyInput = updated
                if (secretKeyError != null) {
                    secretKeyError = null
                }
            },
            onDismiss = { lockPrivateAccess() },
            onSubmit = {
                if (PrivateAccessConfig.verifySecretKey(secretKeyInput)) {
                    secretKeyInput = ""
                    secretKeyError = null
                    showSecretKeyDialog = false
                    urlDraft = activeUrl
                    urlInputError = null
                    isUrlConfigUnlocked = true
                } else {
                    secretKeyError = "Invalid secret key."
                }
            }
        )
    }

    if (isUrlConfigUnlocked) {
        ModalBottomSheet(
            onDismissRequest = { lockPrivateAccess() },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ) {
            PrivateUrlSheetContent(
                urlDraft = urlDraft,
                errorMessage = urlInputError,
                onUrlDraftChange = { updated ->
                    urlDraft = updated
                    if (urlInputError != null) {
                        urlInputError = null
                    }
                },
                onSelectPreset = { presetUrl ->
                    urlDraft = presetUrl
                    urlInputError = null
                },
                onSaveAndConnect = {
                    when (val result = serverPrefs.setServerUrl(urlDraft)) {
                        is UrlValidationResult.Valid -> {
                            applyAndLoadUrl(
                                newUrl = result.normalizedUrl,
                                toastMessage = "Server URL updated."
                            )
                        }

                        is UrlValidationResult.Invalid -> {
                            urlInputError = result.message
                        }
                    }
                },
                onResetDefault = {
                    val defaultUrl = serverPrefs.resetToDefault()
                    applyAndLoadUrl(
                        newUrl = defaultUrl,
                        toastMessage = "Reset to default EduTrack URL."
                    )
                },
                onClearCache = {
                    webView.clearCache(true)
                    lockPrivateAccess()
                    Toast.makeText(
                        context,
                        "App cache cleared.",
                        Toast.LENGTH_SHORT
                    ).show()
                },
                onCancel = { lockPrivateAccess() }
            )
        }
    }
}

private fun enqueueAuthenticatedDownload(
    context: Context,
    url: String,
    userAgent: String?,
    contentDisposition: String?,
    mimeType: String?
) {
    try {
        val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
        val request = DownloadManager.Request(Uri.parse(url)).apply {
            if (!mimeType.isNullOrBlank()) {
                setMimeType(mimeType)
            }
            val cookies = CookieManager.getInstance().getCookie(url)
            if (!cookies.isNullOrBlank()) {
                addRequestHeader("Cookie", cookies)
            }
            if (!userAgent.isNullOrBlank()) {
                addRequestHeader("User-Agent", userAgent)
            }
            setTitle(fileName)
            setDescription("Downloading from EduTrack")
            setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            try {
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
            } catch (_: SecurityException) {
                setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, fileName)
            }
        }
        val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        manager.enqueue(request)
        Toast.makeText(context, "Downloading $fileName…", Toast.LENGTH_SHORT).show()
    } catch (_: Exception) {
        Toast.makeText(context, "Unable to start download.", Toast.LENGTH_SHORT).show()
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ConnectionErrorOverlay(
    onBrandTap: () -> Unit,
    onBrandLongPress: () -> Unit,
    onRetry: () -> Unit
) {
    Surface(
        modifier = Modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(32.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(
                modifier = Modifier
                    .size(84.dp)
                    .clip(RoundedCornerShape(20.dp))
                    .background(Color.White)
                    .combinedClickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        onClick = onBrandTap,
                        onLongClick = onBrandLongPress
                    )
                    .padding(12.dp),
                contentAlignment = Alignment.Center
            ) {
                Image(
                    painter = painterResource(id = R.drawable.ic_edutrack_logo),
                    contentDescription = "EduTrack",
                    modifier = Modifier.fillMaxSize()
                )
            }
            Spacer(modifier = Modifier.height(20.dp))
            Text(
                text = "Unable to connect to EduTrack",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.SemiBold,
                textAlign = TextAlign.Center
            )
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = "Make sure your device is connected to the school network, then try again.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
            Spacer(modifier = Modifier.height(24.dp))
            Button(onClick = onRetry) {
                Icon(
                    painter = painterResource(id = R.drawable.ic_refresh),
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text("Retry")
            }
        }
    }
}

@Composable
private fun SecretKeyDialog(
    keyInput: String,
    errorMessage: String?,
    onKeyInputChange: (String) -> Unit,
    onDismiss: () -> Unit,
    onSubmit: () -> Unit
) {
    var showKey by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = {
            Icon(
                painter = painterResource(id = R.drawable.ic_lock),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary
            )
        },
        title = {
            Text(
                text = "Private Access",
                fontWeight = FontWeight.SemiBold
            )
        },
        text = {
            Column(modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = "Enter the secret key to access server URL configuration.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(modifier = Modifier.height(14.dp))
                OutlinedTextField(
                    value = keyInput,
                    onValueChange = onKeyInputChange,
                    label = { Text("Secret Key") },
                    singleLine = true,
                    isError = errorMessage != null,
                    supportingText = errorMessage?.let { msg -> { Text(msg) } },
                    visualTransformation = if (showKey) {
                        VisualTransformation.None
                    } else {
                        PasswordVisualTransformation()
                    },
                    trailingIcon = {
                        IconButton(onClick = { showKey = !showKey }) {
                            Icon(
                                painter = painterResource(
                                    id = if (showKey) {
                                        R.drawable.ic_visibility_off
                                    } else {
                                        R.drawable.ic_visibility
                                    }
                                ),
                                contentDescription = if (showKey) "Hide secret key" else "Show secret key"
                            )
                        }
                    },
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Password,
                        imeAction = ImeAction.Done,
                        autoCorrectEnabled = false
                    ),
                    keyboardActions = KeyboardActions(
                        onDone = { onSubmit() }
                    ),
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = onSubmit,
                enabled = keyInput.isNotEmpty()
            ) {
                Text("Unlock")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel")
            }
        }
    )
}

@Composable
private fun PrivateUrlSheetContent(
    urlDraft: String,
    errorMessage: String?,
    onUrlDraftChange: (String) -> Unit,
    onSelectPreset: (String) -> Unit,
    onSaveAndConnect: () -> Unit,
    onResetDefault: () -> Unit,
    onClearCache: () -> Unit,
    onCancel: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(start = 20.dp, end = 20.dp, bottom = 28.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color.White)
                    .padding(4.dp),
                contentAlignment = Alignment.Center
            ) {
                Image(
                    painter = painterResource(id = R.drawable.ic_edutrack_logo),
                    contentDescription = "EduTrack",
                    modifier = Modifier.fillMaxSize()
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Server URL Configuration",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = "Private access unlocked · locks automatically on close",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.primary
                )
            }
        }

        Spacer(modifier = Modifier.height(18.dp))

        OutlinedTextField(
            value = urlDraft,
            onValueChange = onUrlDraftChange,
            label = { Text("EduTrack Server URL") },
            placeholder = { Text(EduTrackServerPreset.DEFAULT_URL) },
            leadingIcon = {
                Icon(
                    painter = painterResource(id = R.drawable.ic_link),
                    contentDescription = null
                )
            },
            singleLine = true,
            isError = errorMessage != null,
            supportingText = {
                Text(
                    text = errorMessage ?: "Enter an http:// or https:// EduTrack server address."
                )
            },
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Uri,
                imeAction = ImeAction.Done,
                autoCorrectEnabled = false
            ),
            keyboardActions = KeyboardActions(
                onDone = { onSaveAndConnect() }
            ),
            modifier = Modifier.fillMaxWidth()
        )

        Spacer(modifier = Modifier.height(12.dp))

        Text(
            text = "Quick presets",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(modifier = Modifier.height(6.dp))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            EduTrackServerPreset.entries.forEach { preset ->
                AssistChip(
                    onClick = { onSelectPreset(preset.url) },
                    label = { Text(preset.displayName) }
                )
            }
        }

        Spacer(modifier = Modifier.height(18.dp))

        Button(
            onClick = onSaveAndConnect,
            modifier = Modifier.fillMaxWidth()
        ) {
            Icon(
                painter = painterResource(id = R.drawable.ic_check_circle),
                contentDescription = null,
                modifier = Modifier.size(18.dp)
            )
            Spacer(modifier = Modifier.width(8.dp))
            Text("Save & Connect")
        }

        Spacer(modifier = Modifier.height(14.dp))
        HorizontalDivider()
        Spacer(modifier = Modifier.height(14.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            OutlinedButton(
                onClick = onResetDefault,
                modifier = Modifier.weight(1f)
            ) {
                Icon(
                    painter = painterResource(id = R.drawable.ic_restore),
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text("Reset Default")
            }
            OutlinedButton(
                onClick = onClearCache,
                modifier = Modifier.weight(1f)
            ) {
                Text("Clear Cache")
            }
        }

        Spacer(modifier = Modifier.height(8.dp))
        TextButton(
            onClick = onCancel,
            modifier = Modifier.align(Alignment.End)
        ) {
            Text("Lock & Close")
        }
    }
}
