# 一時的な確認: 画面の写真を小さくして、ログへ書き出す
cd "$1" || exit 0
for file in *.png; do
  [ -e "$file" ] || exit 0
  sips -s format jpeg -s formatOptions 50 -Z 1000 "$file" --out "${file%.png}.jpg" > /dev/null
  echo "IMG ${file%.png}"
  base64 -i "${file%.png}.jpg" | tr -d '\n' | fold -w 4000 | sed 's/^/B64 /'
  echo
  echo "END"
done
