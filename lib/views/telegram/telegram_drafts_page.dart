import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../models/product_model.dart';
import '../../models/telegram_draft_model.dart';
import '../../providers/admin_web_panel_provider.dart';
import '../../view_model/telegram_draft_view_model.dart';
import '../widgets/confirm_action_dialog.dart';

/// Telegram kanalidan bot olib kelgan mahsulotlar. Har birini ochib,
/// kategoriya va sonini tanlab do'konga qo'shasiz yoki rad etasiz.
class TelegramDraftsPage extends StatelessWidget {
  const TelegramDraftsPage({super.key});

  static const brandColor = Color(0xFFDD5D79);

  static String formatPrice(int? price) {
    if (price == null) return "Narx yo'q";
    final digits = price.toString();
    final buf = StringBuffer();
    for (int i = 0; i < digits.length; i++) {
      if (i > 0 && (digits.length - i) % 3 == 0) buf.write(" ");
      buf.write(digits[i]);
    }
    return "$buf so'm";
  }

  void confirmReject(BuildContext context, TelegramDraftModel draft) {
    showDialog(
      context: context,
      builder: (dialogContext) => Center(
        child: SizedBox(
          width: 420,
          child: ConfirmActionDialog(
            dialogBodyText:
                "\"${draft.name}\" do'konga qo'shilmaydi va ro'yxatdan olib tashlanadi.",
            onYesCallback: () {
              TelegramDraftViewModel().reject(draftId: draft.id);
              Navigator.pop(dialogContext);
            },
            onNoCallback: () => Navigator.pop(dialogContext),
          ),
        ),
      ),
    );
  }

  Widget buildChip(String text, Color color, IconData icon) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color.withAlpha(30),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: color),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              text,
              style: TextStyle(
                fontSize: 12,
                color: color,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget buildImage(TelegramDraftModel draft) {
    Widget child;
    if (draft.image.isEmpty) {
      child = const Icon(
        Icons.image_not_supported,
        size: 40,
        color: Colors.grey,
      );
    } else {
      child = Image.memory(
        base64Decode(draft.image),
        fit: BoxFit.cover,
        errorBuilder: (_, _, _) => const Icon(Icons.broken_image, size: 40),
      );
    }
    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Container(
        width: 120,
        height: 120,
        color: Colors.grey.shade100,
        child: child,
      ),
    );
  }

  Widget buildCard(
    BuildContext context,
    TelegramDraftModel draft,
    Set<String> existingNames,
  ) {
    final alreadyExists = existingNames.contains(
      draft.name.trim().toLowerCase(),
    );

    return Card(
      elevation: 2,
      margin: const EdgeInsets.symmetric(vertical: 8),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            buildImage(draft),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    draft.name.isEmpty ? "(nomsiz)" : draft.name,
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Text(
                        formatPrice(draft.newPrice),
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                          color: brandColor,
                        ),
                      ),
                      if (draft.oldPrice != null) ...[
                        const SizedBox(width: 8),
                        Text(
                          formatPrice(draft.oldPrice),
                          style: const TextStyle(
                            color: Colors.grey,
                            decoration: TextDecoration.lineThrough,
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    draft.desc,
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: Colors.grey.shade700, height: 1.3),
                  ),
                  if (alreadyExists || draft.warnings.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        if (alreadyExists)
                          buildChip(
                            "Bu nomli mahsulot panelda allaqachon bor",
                            Colors.red,
                            Icons.copy_all,
                          ),
                        ...draft.warnings.map(
                          (w) => buildChip(
                            w,
                            Colors.orange.shade800,
                            Icons.warning_amber_rounded,
                          ),
                        ),
                      ],
                    ),
                  ],
                  if (draft.postLink.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    SelectableText(
                      draft.postLink,
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.blueGrey.shade400,
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      ElevatedButton.icon(
                        onPressed: () => Navigator.pushNamed(
                          context,
                          "/update_product",
                          arguments: draft,
                        ),
                        icon: const Icon(Icons.add_task),
                        label: const Text("Ko'rib chiqish va qo'shish"),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: brandColor,
                          foregroundColor: Colors.white,
                        ),
                      ),
                      TextButton.icon(
                        onPressed: () => confirmReject(context, draft),
                        icon: const Icon(Icons.close),
                        label: const Text("Rad etish"),
                        style: TextButton.styleFrom(
                          foregroundColor: Colors.grey.shade700,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: brandColor,
        foregroundColor: Colors.white,
        title: const Text("Telegram'dan kelgan mahsulotlar"),
      ),
      body: Consumer<AdminWebPanelProvider>(
        builder: (context, provider, _) {
          final drafts = TelegramDraftModel.fromJsonList(
            provider.telegramDraftsList,
          );
          final existingNames = ProductModel.fromJsonList(
            provider.productsList,
          ).map((p) => p.nameProduct.trim().toLowerCase()).toSet();

          if (drafts.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.inbox_outlined,
                      size: 64,
                      color: Colors.grey.shade400,
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      "Yangi mahsulot yo'q",
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      "Kanalga \"Narxi: ...\" yozilgan post joylansa, u shu yerda paydo bo'ladi.",
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Colors.grey.shade600),
                    ),
                  ],
                ),
              ),
            );
          }

          return ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: drafts.length,
            itemBuilder: (context, index) => Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 900),
                child: buildCard(context, drafts[index], existingNames),
              ),
            ),
          );
        },
      ),
    );
  }
}
