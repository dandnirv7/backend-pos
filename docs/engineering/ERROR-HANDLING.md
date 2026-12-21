# Error backend

Gunakan envelope/mapping HTTP yang sudah ada; sumber kontrak di [OpenAPI](../../openapi.json). Batch sync dapat melaporkan `REJECTED` per mutasi tanpa membatalkan mutasi lain; beda payload untuk key batch yang sama adalah konflik.
