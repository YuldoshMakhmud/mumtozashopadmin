import 'package:cloud_firestore/cloud_firestore.dart';

/// Telegram kanalidan bot olib kelgan, hali tasdiqlanmagan mahsulot
/// (`pending_products` kolleksiyasi).
class TelegramDraftModel {
  final String id;
  final String name;
  final String desc;
  final String image;
  final String imageSource;
  final int? newPrice;
  final int? oldPrice;
  final List<String> warnings;
  final String postLink;
  final DateTime? postedAt;

  TelegramDraftModel({
    required this.id,
    required this.name,
    required this.desc,
    required this.image,
    required this.imageSource,
    required this.newPrice,
    required this.oldPrice,
    required this.warnings,
    required this.postLink,
    required this.postedAt,
  });

  factory TelegramDraftModel.fromJson(Map<String, dynamic> json, String docId) {
    final source = (json["source"] as Map<String, dynamic>?) ?? {};
    final posted = json["posted_at"] ?? json["created_at"];
    return TelegramDraftModel(
      id: docId,
      name: json["name"] ?? "",
      desc: json["desc"] ?? "",
      image: json["image"] ?? "",
      imageSource: json["image_source"] ?? "",
      newPrice: (json["new_price"] as num?)?.toInt(),
      oldPrice: (json["old_price"] as num?)?.toInt(),
      warnings: List<String>.from(json["warnings"] ?? const []),
      postLink: source["link"] ?? "",
      postedAt: posted is Timestamp ? posted.toDate() : null,
    );
  }

  static List<TelegramDraftModel> fromJsonList(
    List<QueryDocumentSnapshot> list,
  ) {
    final drafts = list
        .map(
          (d) => TelegramDraftModel.fromJson(
            d.data() as Map<String, dynamic>,
            d.id,
          ),
        )
        .toList();
    // Yangi postlar tepada
    drafts.sort(
      (a, b) =>
          (b.postedAt ?? DateTime(0)).compareTo(a.postedAt ?? DateTime(0)),
    );
    return drafts;
  }
}
