package migrations

import "ganigeorgiev.com/pocketbase/pocketbase/core"

// The armory's AI offers Claude Opus 5.6 and Claude Sonnet 5.6 in place of their 5.5 models
// (backend/odyle/armoryai.go), at the same prices. A model saved under Armory AI moves to its
// successor: one no longer offered would read as the default, so a server on Sonnet would end up
// on Opus, at twice the price.
func init() {
	register("1791763310_claude_5_6.go", func(app core.App) error {
		return swapAiModels(app, "5-5", "5-6")
	}, func(app core.App) error {
		return swapAiModels(app, "5-6", "5-5")
	})
}

func swapAiModels(app core.App, from, to string) error {
	return inOrder(app,
		"UPDATE odyle_settings SET aiModel = 'claude-opus-"+to+"' WHERE aiModel = 'claude-opus-"+from+"'",
		"UPDATE odyle_settings SET aiModel = 'claude-sonnet-"+to+"' WHERE aiModel = 'claude-sonnet-"+from+"'",
	)
}
