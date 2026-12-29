package server

import (
	_ "embed"
	"io/fs"
	"net/http"

	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files/v2"
)

//go:generate go -C ../.. tool go-swagger3 --module-path . --main-file-path cmd/api/main.go --output internal/server/openapi.json --strict

//go:embed openapi.json
var spec []byte

const page = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ripplesight · OpenAPI</title><link rel="stylesheet" href="/docs/swagger-ui.css">
</head><body><div id="swagger-ui"></div><script src="/docs/swagger-ui-bundle.js"></script>
<script src="/docs/init.js"></script></body></html>`

func documentation(r *gin.Engine) {
	r.GET("/openapi.json", func(c *gin.Context) { c.Data(http.StatusOK, "application/json", spec) })
	r.GET("/docs", func(c *gin.Context) {
		c.Header("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'")
		c.Data(200, "text/html; charset=utf-8", []byte(page))
	})
	r.GET("/docs/init.js", func(c *gin.Context) {
		c.Data(200, "text/javascript", []byte(`SwaggerUIBundle({url:"/openapi.json",dom_id:"#swagger-ui",validatorUrl:null,supportedSubmitMethods:[]});`))
	})
	for file, mime := range map[string]string{"swagger-ui-bundle.js": "text/javascript", "swagger-ui.css": "text/css"} {
		r.GET("/docs/"+file, func(c *gin.Context) {
			data, err := fs.ReadFile(swaggerFiles.FS, file)
			if err != nil {
				c.AbortWithStatus(http.StatusInternalServerError)
				return
			}
			c.Data(200, mime, data)
		})
	}
}
